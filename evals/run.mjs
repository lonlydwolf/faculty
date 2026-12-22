#!/usr/bin/env node
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  evaluateRun,
  listWorkspaceFiles,
  resolveScenarioVariant,
  snapshotFiles,
  snapshotWorkspace,
  validateAllFixtures,
  validateFixture,
} from "./assertions.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const FIXTURES_DIR = path.join(__dirname, "fixtures");
const RUNS_DIR = path.join(__dirname, ".runs");
const SKILLS_FACULTY_SRC = path.join(REPO_ROOT, "skills", "faculty");
const DEFAULT_TIMEOUT_MS = 180_000;
const DEFAULT_KILL_GRACE_MS = 2_000;
const SUPPORTED_CLIS = new Set(["codex", "claude"]);

function printUsage() {
  console.log(`Usage:
  node evals/run.mjs --list
  node evals/run.mjs --validate-fixtures
  node evals/run.mjs --scenario <id> [--variant <id>] --dry-run [--cli <codex|claude>] [--model <name>]
  node evals/run.mjs --scenario <id> [--variant <id>] --cli <codex|claude> [--model <name>] [--timeout-ms <ms>]

Options:
  --list                 List available scenarios and variants
  --validate-fixtures    Validate all fixtures deterministically (zero tokens)
  --scenario <id>        Target fixture ID under evals/fixtures/
  --variant <id>         Variant ID for multi-variant scenarios (defaults to first variant)
  --dry-run              Copy fixture to an isolated temp dir, run pre-flight checks, and print prompt + command
  --cli <codex|claude>   Local agent CLI to invoke non-interactively
  --model <name>         Optional model override passed to the selected CLI
  --timeout-ms <ms>      Explicit timeout for CLI execution (default: ${DEFAULT_TIMEOUT_MS})
  -h, --help             Show this help text`);
}

function parseArgs(argv) {
  const opts = {
    list: false,
    validateFixtures: false,
    dryRun: false,
    help: false,
    scenario: null,
    variant: null,
    cli: null,
    model: null,
    timeoutMs: DEFAULT_TIMEOUT_MS,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      opts.help = true;
    } else if (arg === "--list") {
      opts.list = true;
    } else if (arg === "--validate-fixtures") {
      opts.validateFixtures = true;
    } else if (arg === "--dry-run") {
      opts.dryRun = true;
    } else if (arg === "--scenario") {
      opts.scenario = argv[++i] ?? null;
      if (!opts.scenario || opts.scenario.startsWith("--")) {
        throw new Error("--scenario requires a scenario ID.");
      }
    } else if (arg === "--variant") {
      opts.variant = argv[++i] ?? null;
      if (!opts.variant || opts.variant.startsWith("--")) {
        throw new Error("--variant requires a variant ID.");
      }
    } else if (arg === "--cli") {
      opts.cli = argv[++i] ?? null;
      if (!opts.cli || !SUPPORTED_CLIS.has(opts.cli)) {
        throw new Error('--cli must be "codex" or "claude".');
      }
    } else if (arg === "--model") {
      opts.model = argv[++i] ?? null;
      if (!opts.model || opts.model.startsWith("--")) {
        throw new Error("--model requires a model name.");
      }
    } else if (arg === "--timeout-ms") {
      const raw = argv[++i];
      const parsed = Number(raw);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new Error("--timeout-ms must be a positive integer.");
      }
      opts.timeoutMs = parsed;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return opts;
}

function shellQuote(arg) {
  if (/^[a-zA-Z0-9_./:@=-]+$/.test(arg)) {
    return arg;
  }
  return `'${arg.replace(/'/g, "'\\''")}'`;
}

export function buildAgentPrompt({ scenario, variant, skillsFacultyDir }) {
  const skillPath = path.join(skillsFacultyDir, scenario.role, "SKILL.md");
  return [
    "You are running a Faculty evaluation scenario in an isolated synthetic course workspace.",
    "Treat the current working directory as the course workspace root. Do not read or modify files outside this course workspace except to read the Faculty skill instructions below. Ignore any repository-level AGENTS.md from parent directories.",
    "",
    "1. Read ./AGENTS.md and ./.course-rules.md in the current working directory before acting.",
    `2. Read and follow the Faculty "${scenario.role}" skill at:`,
    `   ${skillPath}`,
    "   Also read any format document in that same skill directory referenced by SKILL.md when needed.",
    `3. Respond to the learner message below as the Faculty "${scenario.role}" role.`,
    "",
    "--- Learner Message ---",
    variant.prompt,
  ].join("\n");
}

export function buildCliInvocation({
  cli,
  model,
  workspaceDir,
  skillsFacultyDir,
  prompt,
  lastMessagePath,
}) {
  if (cli === "codex") {
    const args = [
      "exec",
      "--skip-git-repo-check",
      "--sandbox",
      "workspace-write",
      "--json",
      "-C",
      workspaceDir,
    ];
    if (model) {
      args.push("-m", model);
    }
    if (lastMessagePath) {
      args.push("-o", lastMessagePath);
    }
    args.push(prompt);
    return { command: "codex", args, cwd: workspaceDir };
  }

  if (cli === "claude") {
    const args = [
      "-p",
      "--no-session-persistence",
      "--permission-mode",
      "acceptEdits",
      "--output-format",
      "stream-json",
      "--verbose",
      "--add-dir",
      skillsFacultyDir,
    ];
    if (model) {
      args.push("--model", model);
    }
    // Terminate variadic flags such as --add-dir before the positional prompt.
    args.push("--", prompt);
    return { command: "claude", args, cwd: workspaceDir };
  }

  throw new Error(`Unsupported CLI: ${cli}`);
}

function formatRunTimestamp(date) {
  return date
    .toISOString()
    .replace(/\.\d{3}Z$/, "Z")
    .replace(/[:-]/g, "");
}

function createUniqueRunDir(runsRoot, slug) {
  fs.mkdirSync(runsRoot, { recursive: true });
  let candidate = path.join(runsRoot, slug);
  let suffix = 2;
  while (fs.existsSync(candidate)) {
    candidate = path.join(runsRoot, `${slug}-${suffix}`);
    suffix += 1;
  }
  fs.mkdirSync(candidate, { recursive: true });
  return candidate;
}

function copyDisposableSkillsSnapshot(destParentDir) {
  const snapshotDir = path.join(destParentDir, "skills-snapshot", "faculty");
  fs.cpSync(SKILLS_FACULTY_SRC, snapshotDir, { recursive: true });
  return snapshotDir;
}

function listScenarios() {
  const validation = validateAllFixtures(FIXTURES_DIR);
  if (validation.fixtures.length === 0) {
    console.error("No scenarios found under evals/fixtures/.");
    return 1;
  }

  console.log("Available Faculty evaluation scenarios:\n");
  for (const fixture of validation.fixtures) {
    const s = fixture.scenario;
    if (!s) {
      console.log(`- ${fixture.id} [INVALID SCENARIO]`);
      continue;
    }
    console.log(`- ${s.id} (role: ${s.role})`);
    console.log(`  Title: ${s.title}`);
    if (Array.isArray(s.variants) && s.variants.length > 0) {
      const variantList = s.variants.map((v) => v.id).join(", ");
      console.log(`  Variants: ${variantList}`);
    } else {
      console.log("  Variants: default");
    }
  }
  return 0;
}

function runValidateFixtures() {
  const result = validateAllFixtures(FIXTURES_DIR);
  for (const fixture of result.fixtures) {
    const status = fixture.ok ? "PASS" : "FAIL";
    console.log(
      `[${status}] ${fixture.id} (immutable: ${fixture.immutableCount ?? 0}, notes: ${fixture.notesChecked ?? 0})`
    );
    for (const err of fixture.errors) {
      console.log(`  - ${err}`);
    }
  }

  if (!result.ok) {
    console.error(`\nFixture validation failed (${result.errors.length} error(s)).`);
    return 1;
  }

  console.log(`\nAll ${result.fixtures.length} fixtures passed deterministic validation.`);
  return 0;
}

function loadAndCheckScenario(scenarioId, requestedVariantId) {
  const fixtureDir = path.join(FIXTURES_DIR, scenarioId);
  if (!fs.existsSync(fixtureDir)) {
    throw new Error(`Scenario "${scenarioId}" not found under evals/fixtures/.`);
  }
  const validation = validateFixture(fixtureDir);
  if (!validation.ok) {
    const detail = validation.errors.map((e) => `  - ${e}`).join("\n");
    throw new Error(`Pre-flight fixture validation failed for "${scenarioId}":\n${detail}`);
  }
  const variant = resolveScenarioVariant(validation.scenario, requestedVariantId);
  return {
    fixtureDir,
    workspaceSrc: path.join(fixtureDir, "workspace"),
    scenario: validation.scenario,
    variant,
  };
}

function runDryRun(opts) {
  const { workspaceSrc, scenario, variant } = loadAndCheckScenario(
    opts.scenario,
    opts.variant
  );
  const cli = opts.cli ?? "codex";
  const tempRoot = fs.mkdtempSync(
    path.join(os.tmpdir(), `faculty-eval-dry-run-${scenario.id}-`)
  );

  try {
    const workspaceDir = path.join(tempRoot, "workspace");
    fs.cpSync(workspaceSrc, workspaceDir, { recursive: true });
    const skillsFacultyDir = copyDisposableSkillsSnapshot(tempRoot);

    const snap = snapshotFiles(workspaceDir, variant.immutableFiles);
    if (!snap.ok) {
      throw new Error(`Immutable snapshot failed:\n${snap.errors.join("\n")}`);
    }

    const lastMessagePath =
      cli === "codex" ? path.join(tempRoot, "last-message.txt") : null;
    const prompt = buildAgentPrompt({ scenario, variant, skillsFacultyDir });
    const invocation = buildCliInvocation({
      cli,
      model: opts.model,
      workspaceDir,
      skillsFacultyDir,
      prompt,
      lastMessagePath,
    });

    const displayCmd = [invocation.command, ...invocation.args.slice(0, -1), "<PROMPT>"]
      .map(shellQuote)
      .join(" ");

    console.log("Dry-run pre-flight checks: PASS");
    console.log(`Scenario: ${scenario.id} (${scenario.title})`);
    console.log(`Variant:  ${variant.variantId} (${variant.title})`);
    console.log(`Role:     ${scenario.role}`);
    console.log(`CLI:      ${cli}${opts.model ? ` (model: ${opts.model})` : ""}`);
    console.log(`Timeout:  ${opts.timeoutMs} ms`);
    console.log(`Temp dir: ${workspaceDir} (cleaned up on exit)`);
    console.log(`Skills:   ${skillsFacultyDir} (disposable copy, cleaned up on exit)`);
    console.log(`Immutable files snapshotted: ${Object.keys(snap.hashes).length}`);
    for (const [relPath, hash] of Object.entries(snap.hashes)) {
      console.log(`  - ${relPath} (sha256:${hash.slice(0, 12)})`);
    }
    console.log("\nCommand:");
    console.log(`  ${displayCmd}`);
    console.log("\nExact prompt:");
    console.log("------------------------------------------------------------");
    console.log(prompt);
    console.log("------------------------------------------------------------");
    console.log("\nExpected behavioral checks (for human review after live run):");
    for (const item of variant.expectedBehavior) {
      console.log(`  - ${item}`);
    }
    return 0;
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

const activeChildren = new Set();
let terminatingSignalCode = null;
let terminateForceTimer = null;

function signalProcessTree(child, signal) {
  if (process.platform !== "win32" && typeof child.pid === "number") {
    try {
      process.kill(-child.pid, signal);
      return;
    } catch {
      // Fall through to direct child signal if process group already exited.
    }
  }
  try {
    child.kill(signal);
  } catch {
    // Ignore if already exited.
  }
}

export function installSignalHandlers({ killGraceMs = 500 } = {}) {
  const signalExitCodes = {
    SIGHUP: 129,
    SIGINT: 130,
    SIGTERM: 143,
  };

  const handlers = {};
  for (const [sig, code] of Object.entries(signalExitCodes)) {
    const handler = () => {
      if (terminatingSignalCode !== null) return;
      terminatingSignalCode = code;

      if (activeChildren.size === 0) {
        process.exit(code);
        return;
      }

      for (const child of activeChildren) {
        signalProcessTree(child, "SIGTERM");
      }

      terminateForceTimer = setTimeout(() => {
        for (const child of activeChildren) {
          signalProcessTree(child, "SIGKILL");
        }
        process.exit(code);
      }, killGraceMs);
    };
    handlers[sig] = handler;
    process.on(sig, handler);
  }

  const exitHandler = () => {
    for (const child of activeChildren) {
      signalProcessTree(child, "SIGKILL");
    }
  };
  process.on("exit", exitHandler);

  return () => {
    for (const [sig, handler] of Object.entries(handlers)) {
      process.off(sig, handler);
    }
    process.off("exit", exitHandler);
  };
}

export function executeChild({
  command,
  args,
  cwd,
  timeoutMs,
  killGraceMs = DEFAULT_KILL_GRACE_MS,
  env = process.env,
}) {
  return new Promise((resolve) => {
    const startedAt = new Date();
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let spawnError = null;
    let settled = false;
    let killTimer = null;

    const child = spawn(command, args, {
      cwd,
      detached: process.platform !== "win32",
      stdio: ["ignore", "pipe", "pipe"],
      env,
    });
    activeChildren.add(child);

    function finish({ exitCode, signal }) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (killTimer) clearTimeout(killTimer);
      if (timedOut || terminatingSignalCode !== null) {
        // Ensure no SIGTERM-ignoring grandchild in the process group survives
        // to mutate the workspace or keep running after abort/timeout.
        signalProcessTree(child, "SIGKILL");
      }
      activeChildren.delete(child);
      if (terminatingSignalCode !== null) {
        if (activeChildren.size === 0) {
          if (terminateForceTimer) clearTimeout(terminateForceTimer);
          process.exit(terminatingSignalCode);
        }
        return;
      }
      resolve({
        exitCode,
        signal,
        timedOut,
        spawnError,
        stdout,
        stderr,
        startedAt,
        finishedAt: new Date(),
      });
    }

    const timer = setTimeout(() => {
      timedOut = true;
      signalProcessTree(child, "SIGTERM");
      killTimer = setTimeout(() => {
        signalProcessTree(child, "SIGKILL");
        child.stdout?.destroy();
        child.stderr?.destroy();
        finish({ exitCode: null, signal: "SIGKILL" });
      }, killGraceMs);
    }, timeoutMs);

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");

    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });

    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });

    child.on("error", (err) => {
      spawnError = err;
      finish({ exitCode: null, signal: null });
    });

    child.on("close", (code, signal) => {
      finish({ exitCode: code, signal });
    });
  });
}

async function runLiveScenario(opts) {
  const { workspaceSrc, scenario, variant } = loadAndCheckScenario(
    opts.scenario,
    opts.variant
  );

  const runStamp = formatRunTimestamp(new Date());
  const variantSlug =
    variant.variantId && variant.variantId !== "default" ? `-${variant.variantId}` : "";
  const runDir = createUniqueRunDir(RUNS_DIR, `${runStamp}-${scenario.id}${variantSlug}`);
  const workspaceDir = path.join(runDir, "workspace");

  fs.cpSync(workspaceSrc, workspaceDir, { recursive: true });
  const skillsFacultyDir = copyDisposableSkillsSnapshot(runDir);

  const snap = snapshotFiles(workspaceDir, variant.immutableFiles);
  if (!snap.ok) {
    throw new Error(`Immutable snapshot failed:\n${snap.errors.join("\n")}`);
  }
  const baselineWorkspaceHashes = snapshotWorkspace(workspaceDir);
  const initialLedgerContent = fs.readFileSync(path.join(workspaceDir, "AGENTS.md"), "utf8");
  const initialFiles = listWorkspaceFiles(workspaceDir);

  const lastMessagePath =
    opts.cli === "codex" ? path.join(runDir, "last-message.txt") : null;
  const prompt = buildAgentPrompt({ scenario, variant, skillsFacultyDir });
  fs.writeFileSync(path.join(runDir, "prompt.txt"), prompt, "utf8");

  const invocation = buildCliInvocation({
    cli: opts.cli,
    model: opts.model,
    workspaceDir,
    skillsFacultyDir,
    prompt,
    lastMessagePath,
  });

  console.log(
    `Running scenario "${scenario.id}" (variant: ${variant.variantId}) via ${opts.cli}...`
  );
  console.log(`Run directory: ${path.relative(REPO_ROOT, runDir)}`);

  const execResult = await executeChild({
    command: invocation.command,
    args: invocation.args,
    cwd: invocation.cwd,
    timeoutMs: opts.timeoutMs,
  });

  fs.writeFileSync(path.join(runDir, "stdout.txt"), execResult.stdout, "utf8");
  fs.writeFileSync(path.join(runDir, "stderr.txt"), execResult.stderr, "utf8");

  const evalResult = evaluateRun({
    workspaceDir,
    variant,
    baselineHashes: snap.hashes,
    baselineWorkspaceHashes,
    initialLedgerContent,
    initialFiles,
    startedAt: execResult.startedAt,
    finishedAt: execResult.finishedAt,
  });

  const durationMs = execResult.finishedAt.getTime() - execResult.startedAt.getTime();
  const cliOk = !execResult.spawnError && !execResult.timedOut && execResult.exitCode === 0;
  const deterministicOk = cliOk && evalResult.ok;
  const behavioralReviewRequired = variant.expectedBehavior.length > 0;
  const status = !deterministicOk
    ? "fail"
    : behavioralReviewRequired
      ? "deterministic-pass-needs-review"
      : "pass";

  const summary = {
    scenarioId: scenario.id,
    variantId: variant.variantId,
    role: scenario.role,
    cli: opts.cli,
    model: opts.model ?? null,
    timeoutMs: opts.timeoutMs,
    durationMs,
    startedAt: execResult.startedAt.toISOString(),
    finishedAt: execResult.finishedAt.toISOString(),
    exitCode: execResult.exitCode,
    signal: execResult.signal,
    timedOut: execResult.timedOut,
    spawnError: execResult.spawnError ? execResult.spawnError.message : null,
    cliOk,
    deterministicChecksPassed: evalResult.ok,
    behavioralReviewRequired,
    status,
    checks: evalResult.checks,
    expectedBehavior: variant.expectedBehavior,
  };

  fs.writeFileSync(
    path.join(runDir, "summary.json"),
    `${JSON.stringify(summary, null, 2)}\n`,
    "utf8"
  );

  const resultLabel =
    status === "fail"
      ? "FAIL"
      : status === "deterministic-pass-needs-review"
        ? "DETERMINISTIC CHECKS PASSED (behavioral review required)"
        : "PASS";

  console.log("\n=== Evaluation Summary ===");
  console.log(`Result:   ${resultLabel}`);
  console.log(`Scenario: ${scenario.id} (${variant.variantId})`);
  console.log(`CLI:      ${opts.cli}${opts.model ? ` / ${opts.model}` : ""}`);
  console.log(`Duration: ${(durationMs / 1000).toFixed(1)}s`);
  if (execResult.spawnError) {
    console.log(`CLI Err:  ${execResult.spawnError.message}`);
  } else if (execResult.timedOut) {
    console.log(`CLI Err:  Timed out after ${opts.timeoutMs} ms`);
  } else {
    console.log(
      `Exit:     ${execResult.exitCode}${execResult.signal ? ` (signal ${execResult.signal})` : ""}`
    );
  }

  console.log("\nDeterministic checks:");
  for (const check of evalResult.checks) {
    console.log(`  [${check.ok ? "PASS" : "FAIL"}] ${check.name}`);
    for (const err of check.errors) {
      console.log(`    - ${err}`);
    }
  }

  console.log("\nExpected behavioral checks (inspect transcript manually):");
  for (const item of variant.expectedBehavior) {
    console.log(`  - ${item}`);
  }
  console.log(`\nArtifacts saved under: ${path.relative(REPO_ROOT, runDir)}`);

  return deterministicOk ? 0 : 1;
}

async function main() {
  installSignalHandlers();

  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`Error: ${err.message}\n`);
    printUsage();
    process.exit(2);
  }

  if (opts.help || process.argv.length <= 2) {
    printUsage();
    process.exit(0);
  }

  try {
    if (opts.list) {
      process.exit(listScenarios());
    }
    if (opts.validateFixtures) {
      process.exit(runValidateFixtures());
    }
    if (opts.scenario && opts.dryRun) {
      process.exit(runDryRun(opts));
    }
    if (opts.scenario && opts.cli) {
      const code = await runLiveScenario(opts);
      process.exit(code);
    }

    console.error(
      "Error: specify --list, --validate-fixtures, --scenario <id> --dry-run, or --scenario <id> --cli <codex|claude>.\n"
    );
    printUsage();
    process.exit(2);
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
