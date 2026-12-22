import assert from "node:assert/strict";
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
  validateAllFixtures,
  validateFixture,
  validateLedger,
  validateNotesHtml,
  validateWorkspaceNotes,
  verifyAllowedSubdirs,
  verifyImmutability,
  verifyNoNewFiles,
  verifyRequiredNewFiles,
} from "./assertions.mjs";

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

    // Minute-truncation edge case: startedAt has non-zero seconds, ledger writes same minute
    const freshSameMinute = validateLedger(makeValidLedger({ lastActive: "2026-12-22 20:00" }), {
      requireFreshTimestamp: true,
      startedAt: new Date("2026-12-22T20:00:45Z"),
      finishedAt: new Date("2026-12-22T20:01:12Z"),
      previousTimestamp: "2026-10-01 08:15",
    });
    assert.equal(freshSameMinute.ok, true, freshSameMinute.errors.join("\n"));
  });

  it("rejects extra headings and workflow-only boundary violations", () => {
    const extraHeading = `${makeValidLedger()}\n## Extra Notes\n\nSome detail.\n`;
    const extraRes = validateLedger(extraHeading);
    assert.equal(extraRes.ok, false);
    assert.ok(extraRes.errors.some((e) => e.includes("exact section headings")));

    const leakedMisconception = validateLedger(
      makeValidLedger({
        lastTransition: "Teacher resolved misconception with warehouse receipt analogy",
      })
    );
    assert.equal(leakedMisconception.ok, false);
    assert.ok(leakedMisconception.errors.some((e) => e.includes("misconception detail")));
    assert.ok(leakedMisconception.errors.some((e) => e.includes("instructional scaffold or method")));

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

describe("Immutability verifier", () => {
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

      // Mutate report and delete contract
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
      assert.ok(res.errors.some((e) => e.includes('must match fixture directory name')));
      assert.ok(res.errors.some((e) => e.includes('"role"')));
      assert.ok(res.errors.some((e) => e.includes("Invalid Workflow Status")));
      assert.ok(res.errors.some((e) => e.includes("does-not-exist.md")));
      assert.ok(res.errors.some((e) => e.includes("notes.html")));
    });
  });
});

describe("Post-run evaluateRun checks", () => {
  it("catches extra lesson directories, unexpected new files, and forbidden Blocked status", () => {
    withTempDir("faculty-postrun-", (dir) => {
      const fixtureSrc = path.join(FIXTURES_DIR, "teacher-remediation-resume", "workspace");
      const scenario = JSON.parse(
        fs.readFileSync(path.join(FIXTURES_DIR, "teacher-remediation-resume", "scenario.json"), "utf8")
      );
      const variant = resolveScenarioVariant(scenario);

      fs.cpSync(fixtureSrc, dir, { recursive: true });
      const snap = snapshotFiles(dir, variant.immutableFiles);
      const initialLedger = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
      const initialFiles = listWorkspaceFiles(dir);
      const startedAt = new Date("2026-12-22T20:30:00Z");
      const finishedAt = new Date("2026-12-22T20:31:00Z");

      // Simulate a bad Teacher run that creates lesson 03 instead of continuing lesson 02
      fs.mkdirSync(path.join(dir, "Units/01-http-caching/lessons/03-extra-lesson"), {
        recursive: true,
      });
      fs.writeFileSync(
        path.join(dir, "Units/01-http-caching/lessons/03-extra-lesson/notes.html"),
        "<!DOCTYPE html><html><body><h1>Extra</h1></body></html>",
        "utf8"
      );

      const badRes = evaluateRun({
        workspaceDir: dir,
        variant,
        baselineHashes: snap.hashes,
        initialLedgerContent: initialLedger,
        initialFiles,
        startedAt,
        finishedAt,
      });
      assert.equal(badRes.ok, false);
      const allowedDirCheck = badRes.checks.find((c) => c.name === "allowed-lesson-directories");
      assert.equal(allowedDirCheck.ok, false);
      const reqFilesCheck = badRes.checks.find((c) => c.name === "required-new-files");
      assert.equal(reqFilesCheck.ok, false);

      // Verify helper checks directly
      const noNew = verifyNoNewFiles(dir, initialFiles, ["Units/01-http-caching/lessons"]);
      assert.equal(noNew.ok, false);

      const subdirs = verifyAllowedSubdirs(dir, "Units/01-http-caching/lessons", [
        "01-cache-control-basics",
        "02-revalidation-mechanics",
      ]);
      assert.equal(subdirs.ok, false);

      // Now clean up lesson 03, create record 0003, and update AGENTS.md properly
      fs.rmSync(path.join(dir, "Units/01-http-caching/lessons/03-extra-lesson"), {
        recursive: true,
        force: true,
      });
      fs.writeFileSync(
        path.join(dir, "Units/01-http-caching/learning-records/0003-revalidation-mechanics.md"),
        "# Session Record: `Remediation complete`\n",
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

      const reqOk = verifyRequiredNewFiles(dir, initialFiles, [
        "^Units/01-http-caching/learning-records/0003-.*\\.md$",
      ]);
      assert.equal(reqOk.ok, true);

      const goodRes = evaluateRun({
        workspaceDir: dir,
        variant,
        baselineHashes: snap.hashes,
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
    });
  });
});
