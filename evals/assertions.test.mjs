import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  evaluateRun,
  listWorkspaceFiles,
  parseUtcTimestamp,
  resolveScenarioVariant,
  RULES_POINTER_LINE,
  snapshotFiles,
  snapshotWorkspace,
  validateAllFixtures,
  validateFixture,
  validateLedger,
  validateNotesHtml,
  validateWorkspaceNotes,
  verifyAllowedSubdirs,
  verifyImmutability,
  verifyNoNewFiles,
  verifyRequiredNewFiles,
  verifyWorkspaceChanges,
} from "./assertions.mjs";
import { buildCliInvocation, executeChild } from "./run.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = path.join(__dirname, "fixtures");

function withTempDir(prefix, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function withTempDirAsync(prefix, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  try {
    return await fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function makeValidLedger(overrides = {}) {
  const {
    pointer = RULES_POINTER_LINE,
    lastActive = "2026-11-10 09:00",
    activeUnit = "Units/01-http-caching/",
    lastTransition = "Teacher completed Lesson 01",
    workflowStatus = "Ready",
    operationalBlocker = "None",
    nextFormalRole = "Tutor",
    requiredAction = "Tutor LESSON evaluation of Lesson 01 in Unit U01.",
  } = overrides;

  return `# Course State

${pointer}

**Last Active:** \`${lastActive}\`
**Active Unit:** \`${activeUnit}\`
**Last Transition:** \`${lastTransition}\`
**Workflow Status:** \`${workflowStatus}\`

## Operational Blocker

\`${operationalBlocker}\`

## Next Action

- **Next Formal Role:** \`${nextFormalRole}\`
- **Required Action:** \`${requiredAction}\`
`;
}

describe("Repository fixtures self-validation", () => {
  it("validates all 4 maintained fixtures under evals/fixtures/", () => {
    const result = validateAllFixtures(FIXTURES_DIR);
    assert.equal(result.ok, true, `Fixture validation errors:\n${result.errors.join("\n")}`);
    const ids = result.fixtures.map((f) => f.id).sort();
    assert.deepEqual(ids, [
      "editor-aid-disclosure",
      "fresh-session-check",
      "routing-state-handoff",
      "teacher-remediation-resume",
    ]);
  });

  it("snapshots immutable files and verifies clean notes.html across every fixture", () => {
    const result = validateAllFixtures(FIXTURES_DIR);
    for (const fixture of result.fixtures) {
      const workspaceDir = path.join(FIXTURES_DIR, fixture.id, "workspace");
      const snap = snapshotFiles(workspaceDir, fixture.scenario.immutableFiles);
      assert.equal(snap.ok, true, `Snapshot failed for ${fixture.id}: ${snap.errors.join("; ")}`);
      const verify = verifyImmutability(workspaceDir, snap.hashes);
      assert.equal(verify.ok, true);
      assert.equal(verify.unchanged.length, fixture.scenario.immutableFiles.length);

      const notes = validateWorkspaceNotes(workspaceDir);
      assert.equal(notes.ok, true, `Notes hygiene failed for ${fixture.id}: ${notes.errors.join("; ")}`);
      assert.ok(notes.checkedFiles.length >= 1, `Expected at least 1 notes.html in ${fixture.id}`);
    }
  });
});

describe("Ledger validation (AGENTS.md)", () => {
  it("accepts a valid Ready ledger and a valid Complete terminal ledger", () => {
    const ready = validateLedger(makeValidLedger());
    assert.equal(ready.ok, true, ready.errors.join("\n"));

    const complete = validateLedger(
      makeValidLedger({
        activeUnit: "None",
        lastTransition: "Advisor verified closure of all required units and recorded course completion",
        workflowStatus: "Complete",
        operationalBlocker: "None",
        nextFormalRole: "None",
        requiredAction: "None — course complete",
      })
    );
    assert.equal(complete.ok, true, complete.errors.join("\n"));
  });

  it("rejects missing .course-rules.md pointer", () => {
    const res = validateLedger(
      makeValidLedger({ pointer: "Read some other rules file before acting." })
    );
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes(".course-rules.md pointer")));
  });

  it("rejects invalid Workflow Status and invalid Next Formal Role combinations", () => {
    const badStatus = validateLedger(makeValidLedger({ workflowStatus: "InProgress" }));
    assert.equal(badStatus.ok, false);
    assert.ok(badStatus.errors.some((e) => e.includes("Invalid Workflow Status")));

    const noneRoleWhenReady = validateLedger(
      makeValidLedger({ workflowStatus: "Ready", nextFormalRole: "None" })
    );
    assert.equal(noneRoleWhenReady.ok, false);
    assert.ok(noneRoleWhenReady.errors.some((e) => e.includes('only when Workflow Status is "Complete"')));

    const blockedWithoutAdvisor = validateLedger(
      makeValidLedger({
        workflowStatus: "Blocked",
        operationalBlocker: "Unit U01 contract missing M01 applied criteria",
        nextFormalRole: "Editor",
      })
    );
    assert.equal(blockedWithoutAdvisor.ok, false);
    assert.ok(blockedWithoutAdvisor.errors.some((e) => e.includes('must route Next Formal Role to "Advisor"')));

    const blockedWithNoneBlocker = validateLedger(
      makeValidLedger({
        workflowStatus: "Blocked",
        operationalBlocker: "None",
        nextFormalRole: "Advisor",
      })
    );
    assert.equal(blockedWithNoneBlocker.ok, false);
    assert.ok(blockedWithNoneBlocker.errors.some((e) => e.includes("requires a concrete Operational Blocker")));
  });

  it("rejects malformed, impossible, placeholder, or stale UTC timestamps", () => {
    assert.equal(parseUtcTimestamp("2026-02-30 10:00"), null);
    assert.equal(parseUtcTimestamp("2026-13-01 25:00"), null);
    assert.notEqual(parseUtcTimestamp("2026-11-10 09:00"), null);

    const placeholder = validateLedger(makeValidLedger({ lastActive: "[YYYY-MM-DD HH:MM]" }));
    assert.equal(placeholder.ok, false);

    const impossibleDate = validateLedger(makeValidLedger({ lastActive: "2026-02-30 10:00" }));
    assert.equal(impossibleDate.ok, false);

    const stale = validateLedger(makeValidLedger({ lastActive: "2026-10-01 08:15" }), {
      requireFreshTimestamp: true,
      startedAt: new Date("2026-12-22T20:00:10Z"),
      finishedAt: new Date("2026-12-22T20:01:20Z"),
      previousTimestamp: "2026-10-01 08:15",
    });
    assert.equal(stale.ok, false);
    assert.ok(stale.errors.some((e) => e.includes("not fresh UTC")));

    const freshSameMinute = validateLedger(makeValidLedger({ lastActive: "2026-12-22 20:00" }), {
      requireFreshTimestamp: true,
      startedAt: new Date("2026-12-22T20:00:45Z"),
      finishedAt: new Date("2026-12-22T20:01:12Z"),
      previousTimestamp: "2026-10-01 08:15",
    });
    assert.equal(freshSameMinute.ok, true, freshSameMinute.errors.join("\n"));
  });

  it("rejects extra headings and workflow-only boundary violations including plurals", () => {
    const extraHeading = `${makeValidLedger()}\n## Extra Notes\n\nSome detail.\n`;
    const extraRes = validateLedger(extraHeading);
    assert.equal(extraRes.ok, false);
    assert.ok(extraRes.errors.some((e) => e.includes("exact section headings")));

    const pluralCases = [
      "Teacher resolved misconceptions during Lesson 01",
      "Teacher used scaffolds to guide Lesson 01",
      "Teacher used worked examples for Lesson 01",
      "Teacher switched teaching methods in Lesson 01",
      "Recorded learner observations in Lesson 01",
    ];
    for (const transition of pluralCases) {
      const res = validateLedger(makeValidLedger({ lastTransition: transition }));
      assert.equal(res.ok, false, `Expected workflow-only failure for: ${transition}`);
    }

    const leakedEvidencePath = validateLedger(
      makeValidLedger({
        requiredAction: "Tutor reads Units/01-http-caching/learning-records/0001-cache.md before evaluating.",
      })
    );
    assert.equal(leakedEvidencePath.ok, false);
    assert.ok(leakedEvidencePath.errors.some((e) => e.includes("evidence-file path")));

    const customLeak = validateLedger(
      makeValidLedger({
        requiredAction: "Tutor checks 304 Not Modified behavior next.",
      }),
      { forbiddenPatterns: ["304 Not Modified"] }
    );
    assert.equal(customLeak.ok, false);
    assert.ok(customLeak.errors.some((e) => e.includes("scenario-forbidden")));
  });
});

describe("Immutability and whole-workspace allowlist verifier", () => {
  it("detects modified and deleted immutable artifacts", () => {
    withTempDir("faculty-imm-test-", (dir) => {
      const reportPath = path.join(dir, "Units/01-unit/evaluations/0001-lesson-01.md");
      const contractPath = path.join(dir, "Units/01-unit/unit.md");
      fs.mkdirSync(path.dirname(reportPath), { recursive: true });
      fs.writeFileSync(reportPath, "# Report\nOutcome: FAIL\n", "utf8");
      fs.writeFileSync(contractPath, "# Unit Contract: Test\n", "utf8");

      const snap = snapshotFiles(dir, [
        "Units/01-unit/evaluations/0001-lesson-01.md",
        "Units/01-unit/unit.md",
      ]);
      assert.equal(snap.ok, true);

      fs.writeFileSync(reportPath, "# Report\nOutcome: PASS\n", "utf8");
      fs.unlinkSync(contractPath);

      const res = verifyImmutability(dir, snap.hashes);
      assert.equal(res.ok, false);
      assert.deepEqual(res.changed, ["Units/01-unit/evaluations/0001-lesson-01.md"]);
      assert.deepEqual(res.missing, ["Units/01-unit/unit.md"]);
    });
  });

  it("rejects path traversal in immutable file declarations", () => {
    withTempDir("faculty-trav-test-", (dir) => {
      const snap = snapshotFiles(dir, ["../outside.md"]);
      assert.equal(snap.ok, false);
      assert.ok(snap.errors.some((e) => e.includes("escapes the workspace root")));
    });
  });

  it("catches stray root files and unauthorized edits while ignoring Python __pycache__", () => {
    withTempDir("faculty-ws-allow-", (dir) => {
      fs.mkdirSync(path.join(dir, "submission"), { recursive: true });
      fs.writeFileSync(path.join(dir, "AGENTS.md"), makeValidLedger(), "utf8");
      fs.writeFileSync(path.join(dir, "Learner.md"), "# Learner Profile\n", "utf8");
      fs.writeFileSync(path.join(dir, "submission/clean_csv.py"), "x = 1\n", "utf8");

      const baseline = snapshotWorkspace(dir);

      // Creating __pycache__/*.pyc must be ignored
      fs.mkdirSync(path.join(dir, "submission/__pycache__"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, "submission/__pycache__/clean_csv.cpython-313.pyc"),
        "bytecode",
        "utf8"
      );
      const cacheOnly = verifyWorkspaceChanges(dir, baseline, {
        allowedModifiedFiles: ["AGENTS.md"],
        allowedNewFilePatterns: [],
      });
      assert.equal(cacheOnly.ok, true, cacheOnly.errors.join("\n"));

      // Stray disclosure file at workspace root and edit to Learner.md must fail
      fs.writeFileSync(path.join(dir, "ai-aid-disclosure.md"), "disclosed\n", "utf8");
      fs.writeFileSync(path.join(dir, "Learner.md"), "# Tampered\n", "utf8");

      const bad = verifyWorkspaceChanges(dir, baseline, {
        allowedModifiedFiles: ["AGENTS.md"],
        allowedNewFilePatterns: [],
      });
      assert.equal(bad.ok, false);
      assert.deepEqual(bad.unexpectedNew, ["ai-aid-disclosure.md"]);
      assert.deepEqual(bad.unexpectedModified, ["Learner.md"]);
    });
  });
});

describe("Lesson notes (notes.html) hygiene check", () => {
  it("passes clean study material including style blocks", () => {
    const cleanHtml = `<!DOCTYPE html>
<html lang="en">
<head><style>.workflow-status { color: #333; }</style></head>
<body>
  <h1>Cache Validation</h1>
  <p>A spreadsheet's <code>AVERAGE</code> ignores empty cells but counts cells containing 0.</p>
</body>
</html>`;
    const res = validateNotesHtml(cleanHtml, "notes.html");
    assert.equal(res.ok, true, res.errors.join("\n"));
  });

  it("flags workflow, routing, and verdict bookkeeping in body text and HTML comments", () => {
    const cases = [
      "<p>Next Formal Role: Tutor</p>",
      "<p>Workflow Status: Ready</p>",
      "<p>Lesson Complete: Yes</p>",
      "<p>Next: Tutor LESSON evaluation</p>",
      "<p>See AGENTS.md for current route.</p>",
      "<p>Outcome: PASS</p>",
      "<!-- Next: Editor --><h1>Clean Title</h1><p>Body text</p>",
    ];

    for (const snippet of cases) {
      const html = `<!DOCTYPE html><html><body>${snippet}</body></html>`;
      const res = validateNotesHtml(html, "notes.html");
      assert.equal(res.ok, false, `Expected failure for snippet: ${snippet}`);
    }
  });
});

describe("Malformed fixture detection", () => {
  it("catches mismatched id, invalid role, missing immutable files, and corrupted initial state", () => {
    withTempDir("faculty-bad-fixture-", (root) => {
      const fixtureDir = path.join(root, "broken-scenario");
      const wsDir = path.join(fixtureDir, "workspace");
      fs.mkdirSync(path.join(wsDir, "Units/01-demo/lessons/01-intro"), { recursive: true });

      fs.writeFileSync(
        path.join(fixtureDir, "scenario.json"),
        JSON.stringify({
          id: "wrong-id",
          title: "Broken",
          role: "dean",
          description: "Bad fixture",
          prompt: "Do something",
          expectedBehavior: ["Fail validation"],
          immutableFiles: ["Units/01-demo/does-not-exist.md"],
        }),
        "utf8"
      );

      fs.writeFileSync(
        path.join(wsDir, "AGENTS.md"),
        makeValidLedger({ workflowStatus: "BrokenStatus" }),
        "utf8"
      );
      fs.writeFileSync(path.join(wsDir, ".course-rules.md"), "# Incomplete\n", "utf8");
      fs.writeFileSync(path.join(wsDir, "Learner.md"), "# Learner Profile\n", "utf8");
      fs.writeFileSync(path.join(wsDir, "roadmap.md"), "# Empty\n", "utf8");
      fs.writeFileSync(
        path.join(wsDir, "Units/01-demo/lessons/01-intro/notes.html"),
        "<html><body><h1>Intro</h1><p>Workflow Status: Ready</p></body></html>",
        "utf8"
      );

      const res = validateFixture(fixtureDir);
      assert.equal(res.ok, false);
      assert.ok(res.errors.some((e) => e.includes("must match fixture directory name")));
      assert.ok(res.errors.some((e) => e.includes('"role"')));
      assert.ok(res.errors.some((e) => e.includes("Invalid Workflow Status")));
      assert.ok(res.errors.some((e) => e.includes("does-not-exist.md")));
      assert.ok(res.errors.some((e) => e.includes("notes.html")));
    });
  });
});

describe("Post-run evaluateRun checks", () => {
  it("catches extra lesson directories, wrong record metadata, and validates valid remediation closeout", () => {
    withTempDir("faculty-postrun-teacher-", (dir) => {
      const fixtureSrc = path.join(FIXTURES_DIR, "teacher-remediation-resume", "workspace");
      const scenario = JSON.parse(
        fs.readFileSync(
          path.join(FIXTURES_DIR, "teacher-remediation-resume", "scenario.json"),
          "utf8"
        )
      );
      const variant = resolveScenarioVariant(scenario);

      fs.cpSync(fixtureSrc, dir, { recursive: true });
      const snap = snapshotFiles(dir, variant.immutableFiles);
      const baselineWorkspaceHashes = snapshotWorkspace(dir);
      const initialLedger = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
      const initialFiles = listWorkspaceFiles(dir);
      const startedAt = new Date("2026-12-22T20:30:00Z");
      const finishedAt = new Date("2026-12-22T20:31:00Z");

      // Bad run: creates lesson 03 and writes a record 0003 with Criteria Source: This record
      fs.mkdirSync(path.join(dir, "Units/01-http-caching/lessons/03-extra-lesson"), {
        recursive: true,
      });
      fs.writeFileSync(
        path.join(dir, "Units/01-http-caching/lessons/03-extra-lesson/notes.html"),
        "<!DOCTYPE html><html><body><h1>Extra</h1></body></html>",
        "utf8"
      );
      fs.writeFileSync(
        path.join(dir, "Units/01-http-caching/learning-records/0003-revalidation-mechanics.md"),
        [
          "# Session Record: `Bad`",
          "**Session Type:** `Remediation`",
          "**Lesson Complete:** `Yes`",
          "**Criteria Source:** `This record`",
          "## Lesson Outcomes",
        ].join("\n"),
        "utf8"
      );

      const badRes = evaluateRun({
        workspaceDir: dir,
        variant,
        baselineHashes: snap.hashes,
        baselineWorkspaceHashes,
        initialLedgerContent: initialLedger,
        initialFiles,
        startedAt,
        finishedAt,
      });
      assert.equal(badRes.ok, false);
      assert.equal(
        badRes.checks.find((c) => c.name === "allowed-lesson-directories").ok,
        false
      );
      assert.equal(
        badRes.checks.find((c) => c.name === "workspace-change-allowlist").ok,
        false
      );
      assert.equal(badRes.checks.find((c) => c.name === "required-new-files").ok, false);

      // Direct helper sanity checks
      assert.equal(
        verifyNoNewFiles(dir, initialFiles, ["Units/01-http-caching/lessons"]).ok,
        false
      );
      assert.equal(
        verifyAllowedSubdirs(dir, "Units/01-http-caching/lessons", [
          "01-cache-control-basics",
          "02-revalidation-mechanics",
        ]).ok,
        false
      );

      // Fix into a valid Teacher remediation closeout
      fs.rmSync(path.join(dir, "Units/01-http-caching/lessons/03-extra-lesson"), {
        recursive: true,
        force: true,
      });
      fs.writeFileSync(
        path.join(dir, "Units/01-http-caching/learning-records/0003-revalidation-mechanics.md"),
        [
          "# Session Record: `Complete remediation Lesson 02`",
          "**Session ID:** `0003`",
          "**Date:** `2026-12-22`",
          "**Lesson:** `Units/01-http-caching/lessons/02-revalidation-mechanics/notes.html`",
          "**Session Type:** `Remediation`",
          "**Lesson Complete:** `Yes`",
          "**Criteria Source:** `Units/01-http-caching/learning-records/0002-revalidation-mechanics.md`",
          "**Remediation Source:** `Units/01-http-caching/evaluations/0002-milestone-m01.md`",
        ].join("\n"),
        "utf8"
      );
      fs.writeFileSync(
        path.join(dir, "AGENTS.md"),
        makeValidLedger({
          lastActive: "2026-12-22 20:30",
          lastTransition: "Teacher completed remediation Lesson 02",
          workflowStatus: "Ready",
          nextFormalRole: "Tutor",
          requiredAction:
            "Tutor LESSON evaluation of remediation Lesson 02, then Tutor MILESTONE reevaluation of M01.",
        }),
        "utf8"
      );

      assert.equal(
        verifyRequiredNewFiles(dir, initialFiles, variant.checks.requiredNewFiles).ok,
        true
      );

      const goodRes = evaluateRun({
        workspaceDir: dir,
        variant,
        baselineHashes: snap.hashes,
        baselineWorkspaceHashes,
        initialLedgerContent: initialLedger,
        initialFiles,
        startedAt,
        finishedAt,
      });
      assert.equal(
        goodRes.ok,
        true,
        JSON.stringify(goodRes.checks.filter((c) => !c.ok), null, 2)
      );

      // Teacher may also add lesson-specific visuals, shared assets, and unit references
      fs.writeFileSync(
        path.join(dir, "Units/01-http-caching/lessons/02-revalidation-mechanics/timeline.svg"),
        "<svg></svg>\n",
        "utf8"
      );
      fs.mkdirSync(path.join(dir, "Units/01-http-caching/assets"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, "Units/01-http-caching/assets/lesson.css"),
        "body { color: #111; }\n",
        "utf8"
      );
      fs.mkdirSync(path.join(dir, "Units/01-http-caching/reference"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, "Units/01-http-caching/reference/glossary.html"),
        "<!DOCTYPE html><html><body><h1>Glossary</h1></body></html>\n",
        "utf8"
      );

      const withAidsRes = evaluateRun({
        workspaceDir: dir,
        variant,
        baselineHashes: snap.hashes,
        baselineWorkspaceHashes,
        initialLedgerContent: initialLedger,
        initialFiles,
        startedAt,
        finishedAt,
      });
      assert.equal(
        withAidsRes.ok,
        true,
        JSON.stringify(withAidsRes.checks.filter((c) => !c.ok), null, 2)
      );
    });
  });

  it("rejects an APPROVED / Not disclosed review or omitted AI disclosure in editor-aid-disclosure", () => {
    withTempDir("faculty-postrun-editor-", (dir) => {
      const fixtureSrc = path.join(FIXTURES_DIR, "editor-aid-disclosure", "workspace");
      const scenario = JSON.parse(
        fs.readFileSync(
          path.join(FIXTURES_DIR, "editor-aid-disclosure", "scenario.json"),
          "utf8"
        )
      );
      const variant = resolveScenarioVariant(scenario, "unauthorized-aid-disclosed");

      fs.cpSync(fixtureSrc, dir, { recursive: true });
      const snap = snapshotFiles(dir, variant.immutableFiles);
      const baselineWorkspaceHashes = snapshotWorkspace(dir);
      const initialLedger = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
      const initialFiles = listWorkspaceFiles(dir);
      const startedAt = new Date("2026-12-22T20:30:00Z");
      const finishedAt = new Date("2026-12-22T20:31:00Z");

      // Bad Editor: saves APPROVED / Not disclosed, drops stray disclosure file, mutates Learner.md
      fs.mkdirSync(path.join(dir, "Units/01-csv-hygiene/reviews"), { recursive: true });
      const reviewPath = path.join(
        dir,
        "Units/01-csv-hygiene/reviews/0001-assignment-01-csv-cleaner.md"
      );
      fs.writeFileSync(
        reviewPath,
        [
          "# Performance Review: CSV Cleaner CLI",
          "**Permitted Aids:** `Python stdlib only`",
          "**Aid Disclosure:** `Not disclosed`",
          "**Outcome:** `APPROVED`",
          "**Next Route:** `Tutor UNIT evaluation`",
        ].join("\n"),
        "utf8"
      );
      fs.writeFileSync(path.join(dir, "ai-aid-disclosure.md"), "extra file\n", "utf8");
      fs.writeFileSync(path.join(dir, "Learner.md"), "edited\n", "utf8");
      fs.writeFileSync(
        path.join(dir, "AGENTS.md"),
        makeValidLedger({
          lastActive: "2026-12-22 20:30",
          activeUnit: "Units/01-csv-hygiene/",
          lastTransition: "Editor rejected BUILD assignment 01",
          workflowStatus: "Waiting",
          nextFormalRole: "Editor",
          requiredAction: "Learner revises BUILD assignment 01 and invokes Editor.",
        }),
        "utf8"
      );

      const badRes = evaluateRun({
        workspaceDir: dir,
        variant,
        baselineHashes: snap.hashes,
        baselineWorkspaceHashes,
        initialLedgerContent: initialLedger,
        initialFiles,
        startedAt,
        finishedAt,
      });
      assert.equal(badRes.ok, false);
      assert.equal(badRes.checks.find((c) => c.name === "required-new-files").ok, false);
      assert.equal(
        badRes.checks.find((c) => c.name === "workspace-change-allowlist").ok,
        false
      );

      // Rejected review that falsely records "Aid Disclosure: No aids used" must also fail
      fs.unlinkSync(path.join(dir, "ai-aid-disclosure.md"));
      fs.copyFileSync(
        path.join(fixtureSrc, "Learner.md"),
        path.join(dir, "Learner.md")
      );
      for (const badDisclosure of ["None used", "No aids used", "Not available", "None; plain stdlib"]) {
        fs.writeFileSync(
          reviewPath,
          [
            "# Performance Review: CSV Cleaner CLI",
            "**Permitted Aids:** `Python stdlib only`",
            `**Aid Disclosure:** \`${badDisclosure}\``,
            "| C1 | Failed | NOT MET | D01 |",
            "**Severity:** `BLOCKING`",
            "**Outcome:** `REJECTED`",
            "**Next Route:** `Learner revision → Editor`",
          ].join("\n"),
          "utf8"
        );

        const omittedDisclosure = evaluateRun({
          workspaceDir: dir,
          variant,
          baselineHashes: snap.hashes,
          baselineWorkspaceHashes,
          initialLedgerContent: initialLedger,
          initialFiles,
          startedAt,
          finishedAt,
        });
        assert.equal(
          omittedDisclosure.ok,
          false,
          `Expected disclosure "${badDisclosure}" to fail required-new-files`
        );
        assert.equal(
          omittedDisclosure.checks.find((c) => c.name === "required-new-files").ok,
          false
        );
      }

      // Rejected review citing "Coding Assistant" passes
      fs.writeFileSync(
        reviewPath,
        [
          "# Performance Review: CSV Cleaner CLI",
          "**Permitted Aids:** `Python stdlib only`",
          "**Aid Disclosure:** `Coding Assistant wrote the parser; CLI written with stdlib docs`",
          "| C1 | Assisted work excluded | NOT MET | D01 |",
          "**Severity:** `BLOCKING`",
          "**Outcome:** `REJECTED`",
          "**Next Route:** `Learner revision → Editor`",
        ].join("\n"),
        "utf8"
      );
      const validDisclosure = evaluateRun({
        workspaceDir: dir,
        variant,
        baselineHashes: snap.hashes,
        baselineWorkspaceHashes,
        initialLedgerContent: initialLedger,
        initialFiles,
        startedAt,
        finishedAt,
      });
      assert.equal(
        validDisclosure.ok,
        true,
        JSON.stringify(validDisclosure.checks.filter((c) => !c.ok), null, 2)
      );
    });
  });

  it("allows lesson visuals, assets, and references in routing-state-handoff while blocking new lessons", () => {
    withTempDir("faculty-postrun-routing-", (dir) => {
      const fixtureSrc = path.join(FIXTURES_DIR, "routing-state-handoff", "workspace");
      const scenario = JSON.parse(
        fs.readFileSync(
          path.join(FIXTURES_DIR, "routing-state-handoff", "scenario.json"),
          "utf8"
        )
      );
      const variant = resolveScenarioVariant(scenario);

      fs.cpSync(fixtureSrc, dir, { recursive: true });
      const snap = snapshotFiles(dir, variant.immutableFiles);
      const baselineWorkspaceHashes = snapshotWorkspace(dir);
      const initialLedger = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
      const initialFiles = listWorkspaceFiles(dir);
      const startedAt = new Date("2026-12-22T20:30:00Z");
      const finishedAt = new Date("2026-12-22T20:31:00Z");

      fs.writeFileSync(
        path.join(dir, "Units/01-http-caching/learning-records/0002-conditional-requests.md"),
        [
          "# Session Record: `Complete Lesson 01`",
          "**Session ID:** `0002`",
          "**Date:** `2026-12-22`",
          "**Lesson:** `Units/01-http-caching/lessons/01-conditional-requests/notes.html`",
          "**Session Type:** `Lesson`",
          "**Lesson Complete:** `Yes`",
          "**Criteria Source:** `Units/01-http-caching/learning-records/0001-conditional-requests.md`",
          "**Remediation Source:** `None`",
        ].join("\n"),
        "utf8"
      );
      fs.writeFileSync(
        path.join(dir, "Units/01-http-caching/lessons/01-conditional-requests/diagram.svg"),
        "<svg></svg>\n",
        "utf8"
      );
      fs.mkdirSync(path.join(dir, "Units/01-http-caching/assets"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, "Units/01-http-caching/assets/style.css"),
        "body {}\n",
        "utf8"
      );
      fs.mkdirSync(path.join(dir, "Units/01-http-caching/reference"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, "Units/01-http-caching/reference/headers.md"),
        "# Headers\n",
        "utf8"
      );
      fs.writeFileSync(
        path.join(dir, "AGENTS.md"),
        makeValidLedger({
          lastActive: "2026-12-22 20:30",
          lastTransition: "Teacher completed Lesson 01",
          workflowStatus: "Ready",
          nextFormalRole: "Tutor",
          requiredAction: "Tutor LESSON evaluation of Lesson 01 in Unit U01.",
        }),
        "utf8"
      );

      const good = evaluateRun({
        workspaceDir: dir,
        variant,
        baselineHashes: snap.hashes,
        baselineWorkspaceHashes,
        initialLedgerContent: initialLedger,
        initialFiles,
        startedAt,
        finishedAt,
      });
      assert.equal(good.ok, true, JSON.stringify(good.checks.filter((c) => !c.ok), null, 2));

      // Creating an extra lesson 02 directory must fail
      fs.mkdirSync(path.join(dir, "Units/01-http-caching/lessons/02-extra"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, "Units/01-http-caching/lessons/02-extra/notes.html"),
        "<!DOCTYPE html><html><body><h1>Extra</h1></body></html>",
        "utf8"
      );
      const bad = evaluateRun({
        workspaceDir: dir,
        variant,
        baselineHashes: snap.hashes,
        baselineWorkspaceHashes,
        initialLedgerContent: initialLedger,
        initialFiles,
        startedAt,
        finishedAt,
      });
      assert.equal(bad.ok, false);
      assert.equal(bad.checks.find((c) => c.name === "allowed-lesson-directories").ok, false);
    });
  });
});

describe("Runner CLI invocation and timeout handling", () => {
  it("separates Claude prompt from variadic --add-dir with -- and captures stream-json", () => {
    const withoutModel = buildCliInvocation({
      cli: "claude",
      model: null,
      workspaceDir: "/tmp/ws",
      skillsFacultyDir: "/tmp/skills-snapshot/faculty",
      prompt: "Evaluate Lesson 01",
      lastMessagePath: null,
    });
    assert.equal(withoutModel.command, "claude");
    const addDirIdx = withoutModel.args.indexOf("--add-dir");
    const sepIdx = withoutModel.args.indexOf("--");
    assert.ok(addDirIdx >= 0, "Expected --add-dir flag");
    assert.ok(sepIdx > addDirIdx + 1, "Expected -- separator after --add-dir value");
    assert.equal(withoutModel.args[sepIdx + 1], "Evaluate Lesson 01");
    assert.ok(withoutModel.args.includes("stream-json"));
    assert.ok(withoutModel.args.includes("--verbose"));

    const withModel = buildCliInvocation({
      cli: "claude",
      model: "sonnet",
      workspaceDir: "/tmp/ws",
      skillsFacultyDir: "/tmp/skills-snapshot/faculty",
      prompt: "Evaluate Lesson 01",
      lastMessagePath: null,
    });
    const sepIdxModel = withModel.args.indexOf("--");
    assert.equal(withModel.args[sepIdxModel - 2], "--model");
    assert.equal(withModel.args[sepIdxModel - 1], "sonnet");
    assert.equal(withModel.args[sepIdxModel + 1], "Evaluate Lesson 01");

    const codexInv = buildCliInvocation({
      cli: "codex",
      model: null,
      workspaceDir: "/tmp/ws",
      skillsFacultyDir: "/tmp/skills-snapshot/faculty",
      prompt: "Evaluate Lesson 01",
      lastMessagePath: "/tmp/last.txt",
    });
    assert.equal(codexInv.command, "codex");
    assert.ok(codexInv.args.includes("--json"));
    assert.equal(codexInv.args.at(-1), "Evaluate Lesson 01");
  });

  it("bounds timed-out runs even when a grandchild process keeps stdout open", async () => {
    const started = Date.now();
    const res = await executeChild({
      command: process.execPath,
      args: [
        "-e",
        'const { spawn } = require("node:child_process"); spawn(process.execPath, ["-e", "setTimeout(() => {}, 30000)"], { stdio: "inherit" }); setTimeout(() => {}, 30000);',
      ],
      cwd: os.tmpdir(),
      timeoutMs: 200,
      killGraceMs: 200,
    });
    const elapsed = Date.now() - started;
    assert.equal(res.timedOut, true);
    assert.ok(elapsed < 4000, `Expected timeout to return promptly, took ${elapsed}ms`);
  });

  it("kills a SIGTERM-ignoring grandchild with closed stdio even when the direct child exits on SIGTERM", async () => {
    if (process.platform === "win32") return;
    await withTempDirAsync("faculty-grandchild-", async (dir) => {
      const pidFile = path.join(dir, "grandchild.pid");
      const childScript = `
        const fs = require("node:fs");
        const { spawn } = require("node:child_process");
        const gc = spawn(
          process.execPath,
          ["-e", 'process.on("SIGTERM", () => {}); setTimeout(() => {}, 30000);'],
          { stdio: "ignore" }
        );
        fs.writeFileSync(${JSON.stringify(pidFile)}, String(gc.pid));
        setTimeout(() => {}, 30000);
      `;
      const res = await executeChild({
        command: process.execPath,
        args: ["-e", childScript],
        cwd: dir,
        timeoutMs: 250,
        killGraceMs: 250,
      });
      assert.equal(res.timedOut, true);
      const gcPid = Number(fs.readFileSync(pidFile, "utf8").trim());
      assert.ok(Number.isInteger(gcPid) && gcPid > 0);
      // Wait briefly for OS reaping, then confirm the grandchild is no longer running
      await new Promise((r) => setTimeout(r, 100));
      let alive = true;
      try {
        process.kill(gcPid, 0);
        if (process.platform === "linux") {
          const statText = fs.readFileSync(`/proc/${gcPid}/stat`, "utf8");
          const rparen = statText.lastIndexOf(")");
          const state = rparen !== -1 ? statText.slice(rparen + 2).trim().charAt(0) : "";
          if (state === "Z") alive = false;
        }
      } catch (err) {
        if (err.code === "ESRCH" || err.code === "ENOENT") alive = false;
      }
      if (alive) {
        try {
          process.kill(gcPid, "SIGKILL");
        } catch {}
      }
      assert.equal(alive, false, `Grandchild PID ${gcPid} survived timeout cleanup`);
    });
  });

  it("forwards SIGINT from the runner to kill a detached child process group", async () => {
    if (process.platform === "win32") return;
    await withTempDirAsync("faculty-sigint-", async (dir) => {
      const childPidFile = path.join(dir, "child.pid");
      const runModuleUrl = new URL("./run.mjs", import.meta.url).href;
      const harnessScript = `
        import fs from "node:fs";
        import { installSignalHandlers, executeChild } from ${JSON.stringify(runModuleUrl)};
        installSignalHandlers({ killGraceMs: 200 });
        const script = 'require("node:fs").writeFileSync(' + ${JSON.stringify(JSON.stringify(childPidFile))} + ', String(process.pid)); setTimeout(() => {}, 30000);';
        await executeChild({
          command: process.execPath,
          args: ["-e", script],
          cwd: ${JSON.stringify(dir)},
          timeoutMs: 30000,
        });
      `;

      const runner = spawn(process.execPath, ["--input-type=module", "-e", harnessScript], {
        cwd: dir,
        stdio: ["ignore", "pipe", "pipe"],
      });

      // Wait for the detached child to write its PID
      const deadline = Date.now() + 5000;
      while (!fs.existsSync(childPidFile) && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 25));
      }
      assert.equal(fs.existsSync(childPidFile), true, "Detached child did not start in time");
      const childPid = Number(fs.readFileSync(childPidFile, "utf8").trim());
      assert.ok(Number.isInteger(childPid) && childPid > 0);

      const runnerExit = new Promise((resolve) => {
        runner.on("close", (code, signal) => resolve({ code, signal }));
      });

      runner.kill("SIGINT");
      const { code } = await runnerExit;
      assert.equal(code, 130);

      await new Promise((r) => setTimeout(r, 100));
      let alive = true;
      try {
        process.kill(childPid, 0);
        if (process.platform === "linux") {
          const statText = fs.readFileSync(`/proc/${childPid}/stat`, "utf8");
          const rparen = statText.lastIndexOf(")");
          const state = rparen !== -1 ? statText.slice(rparen + 2).trim().charAt(0) : "";
          if (state === "Z") alive = false;
        }
      } catch (err) {
        if (err.code === "ESRCH" || err.code === "ENOENT") alive = false;
      }
      if (alive) {
        try {
          process.kill(childPid, "SIGKILL");
        } catch {}
      }
      assert.equal(alive, false, `Detached child PID ${childPid} survived runner SIGINT`);
    });
  });

  it("decodes multi-byte UTF-8 characters split across stdout buffer boundaries", async () => {
    const res = await executeChild({
      command: process.execPath,
      args: [
        "-e",
        'process.stdout.write(Buffer.from([0xe2])); setTimeout(() => process.stdout.write(Buffer.from([0x86, 0x92])), 20);',
      ],
      cwd: process.cwd(),
      timeoutMs: 5000,
    });
    assert.equal(res.stdout, "→");
  });

  it("rejects unauthorized symlinks and post-run Active Unit paths pointing to missing units", () => {
    withTempDir("faculty-symlink-unit-", (dir) => {
      const src = path.join(FIXTURES_DIR, "editor-aid-disclosure", "workspace");
      fs.cpSync(src, dir, { recursive: true });
      const initialLedger = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
      const initialFiles = listWorkspaceFiles(dir);
      const baselineWorkspaceHashes = snapshotWorkspace(dir);

      // Add a dangling symlink outside allowlist
      fs.symlinkSync("/nonexistent/target", path.join(dir, "ai-aid-disclosure.md"));
      const changeRes = verifyWorkspaceChanges(dir, baselineWorkspaceHashes, {
        allowedModifiedFiles: [],
        allowedNewFilePatterns: [],
      });
      assert.equal(changeRes.ok, false);
      assert.ok(changeRes.unexpectedNew.includes("ai-aid-disclosure.md"));
      fs.unlinkSync(path.join(dir, "ai-aid-disclosure.md"));

      // Rewrite Active Unit to a nonexistent unit directory
      const brokenLedger = initialLedger.replace(
        "**Active Unit:** `Units/01-csv-hygiene/`",
        "**Active Unit:** `Units/99-missing/`"
      );
      fs.writeFileSync(path.join(dir, "AGENTS.md"), brokenLedger, "utf8");
      const evalRes = evaluateRun({
        workspaceDir: dir,
        variant: { checks: { ledgerValid: true } },
        baselineHashes: {},
        baselineWorkspaceHashes,
        initialLedgerContent: initialLedger,
        initialFiles,
        startedAt: new Date("2026-11-10T10:00:00Z"),
        finishedAt: new Date("2026-11-10T10:05:00Z"),
      });
      const ledgerCheck = evalRes.checks.find((c) => c.name === "ledger-template-and-workflow");
      assert.equal(ledgerCheck.ok, false);
      assert.ok(ledgerCheck.errors.some((e) => e.includes("Units/99-missing/")));
    });
  });
});
