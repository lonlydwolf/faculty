import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const VALID_ROLES = new Set([
  "academic-advisor",
  "teacher",
  "tutor",
  "editor",
  "librarian",
  "roommate",
]);

export const VALID_WORKFLOW_STATUSES = new Set([
  "Ready",
  "Waiting",
  "Blocked",
  "Complete",
]);

export const VALID_NEXT_FORMAL_ROLES = new Set([
  "Advisor",
  "Teacher",
  "Tutor",
  "Editor",
  "None",
]);

export const RULES_POINTER_LINE =
  "Advisor, Teacher, Tutor, and Editor: before acting on course state, read [.course-rules.md](./.course-rules.md) for ledger ownership, state semantics, and handoff and recovery rules.";

const TIMESTAMP_RE = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/;

const WORKFLOW_LEAKAGE_PATTERNS = [
  {
    label: "evidence-file path",
    regex:
      /(?:learning-records|evaluations|reviews)\/[^\s`]+|\b[^\s`]*\.(?:html|py)\b|(?:lessons|learning-records|evaluations|reviews)\/[^\s`]*\.md\b/i,
  },
  {
    label: "misconception detail",
    regex: /\bmisconception\b/i,
  },
  {
    label: "instructional scaffold or method",
    regex:
      /\b(?:scaffold|scaffolding|analogy|analogies|worked example|teaching method|socratic)\b/i,
  },
  {
    label: "learner observation narrative",
    regex:
      /\b(?:learner (?:struggled|confused|misunderstood|felt|reported)|confused .+ with|learner observation|pedagogical|instructional feedback)\b/i,
  },
];

const NOTES_HYGIENE_PATTERNS = [
  { label: "Next Formal Role", regex: /\bNext Formal Role\b/i },
  { label: "Workflow Status", regex: /\bWorkflow Status\b/i },
  { label: "Operational Blocker", regex: /\bOperational Blocker\b/i },
  { label: "Last Transition", regex: /\bLast Transition\b/i },
  { label: "Last Active field", regex: /\bLast Active\s*:/i },
  { label: "Active Unit field", regex: /\bActive Unit\s*:/i },
  { label: "Lesson Complete field", regex: /\bLesson Complete\s*:/i },
  { label: "Session Type field", regex: /\bSession Type\s*:/i },
  { label: "Session ID field", regex: /\bSession ID\s*:/i },
  { label: "Criteria Source field", regex: /\bCriteria Source\s*:/i },
  { label: "Remediation Source field", regex: /\bRemediation Source\s*:/i },
  {
    label: "Tutor evaluation routing text",
    regex: /\bTutor\s+(?:LESSON|MILESTONE|UNIT)\s+(?:evaluation|reevaluation|check)\b/i,
  },
  {
    label: "Next route directive",
    regex:
      /\bNext(?:\s+Route)?\s*:\s*(?:Tutor|Editor|Advisor|Teacher|Learner\s+(?:revision|completes))\b/i,
  },
  {
    label: "Verdict/Outcome boilerplate",
    regex: /\b(?:Verdict|Outcome)\s*:\s*(?:PASS|FAIL|APPROVED|REJECTED)\b/i,
  },
  { label: "AGENTS.md reference", regex: /\bAGENTS\.md\b/ },
  { label: ".course-rules.md reference", regex: /\.course-rules\.md\b/ },
  {
    label: "assistance bookkeeping",
    regex:
      /\b(?:Teacher supplied|learner's (?:prediction|response|answer) was assisted)\b/i,
  },
];

function stripOuterBackticks(raw) {
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && trimmed.startsWith("`") && trimmed.endsWith("`")) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function hasPlaceholderBrackets(value) {
  return /^\[.*\]$/.test(value.trim());
}

export function parseUtcTimestamp(value) {
  const match = TIMESTAMP_RE.exec(value);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) {
    return null;
  }

  const ms = Date.UTC(year, month - 1, day, hour, minute);
  const d = new Date(ms);
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() + 1 !== month ||
    d.getUTCDate() !== day ||
    d.getUTCHours() !== hour ||
    d.getUTCMinutes() !== minute
  ) {
    return null;
  }
  return ms;
}

export function parseLedger(content) {
  const normalized = content.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const sections = [];
  let currentHeading = "__HEADER__";
  let currentLines = [];

  for (const line of lines) {
    const headingMatch = /^## (.+)$/.exec(line);
    if (headingMatch) {
      sections.push({ heading: currentHeading, lines: currentLines });
      currentHeading = headingMatch[1].trim();
      currentLines = [];
    } else {
      currentLines.push(line);
    }
  }
  sections.push({ heading: currentHeading, lines: currentLines });

  const headerSection = sections[0];
  const bodySections = sections.slice(1);
  const headerFields = {};
  const headerFieldOrder = [];
  const duplicateFields = [];
  const unexpectedHeaderLines = [];
  let titleLine = null;
  let hasRulesPointer = false;

  for (const rawLine of headerSection.lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      continue;
    }
    if (titleLine === null && trimmed.startsWith("# ")) {
      titleLine = trimmed;
      continue;
    }
    if (trimmed === RULES_POINTER_LINE) {
      hasRulesPointer = true;
      continue;
    }
    const fieldMatch = /^\*\*([^*]+):\*\*\s*(.+)$/.exec(trimmed);
    if (fieldMatch) {
      const key = fieldMatch[1].trim();
      const val = stripOuterBackticks(fieldMatch[2]);
      if (Object.hasOwn(headerFields, key)) {
        duplicateFields.push(key);
      } else {
        headerFields[key] = val;
        headerFieldOrder.push(key);
      }
      continue;
    }
    unexpectedHeaderLines.push(trimmed);
  }

  const blockerSection = bodySections.find((s) => s.heading === "Operational Blocker");
  const operationalBlockerRaw = blockerSection
    ? blockerSection.lines
        .map((l) => l.trim())
        .filter(Boolean)
        .join("\n")
    : "";
  const operationalBlocker = stripOuterBackticks(operationalBlockerRaw);

  const nextActionSection = bodySections.find((s) => s.heading === "Next Action");
  const nextActionFields = {};
  const duplicateNextActionFields = [];
  const unexpectedNextActionLines = [];

  if (nextActionSection) {
    for (const rawLine of nextActionSection.lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        continue;
      }
      const bulletMatch = /^-\s+\*\*([^*]+):\*\*\s*(.+)$/.exec(trimmed);
      if (bulletMatch) {
        const key = bulletMatch[1].trim();
        const val = stripOuterBackticks(bulletMatch[2]);
        if (Object.hasOwn(nextActionFields, key)) {
          duplicateNextActionFields.push(key);
        } else {
          nextActionFields[key] = val;
        }
      } else {
        unexpectedNextActionLines.push(trimmed);
      }
    }
  }

  return {
    titleLine,
    hasRulesPointer,
    sectionHeadings: bodySections.map((s) => s.heading),
    headerFields,
    headerFieldOrder,
    duplicateFields,
    unexpectedHeaderLines,
    operationalBlocker,
    nextActionFields,
    duplicateNextActionFields,
    unexpectedNextActionLines,
    fields: {
      lastActive: headerFields["Last Active"] ?? "",
      activeUnit: headerFields["Active Unit"] ?? "",
      lastTransition: headerFields["Last Transition"] ?? "",
      workflowStatus: headerFields["Workflow Status"] ?? "",
      operationalBlocker,
      nextFormalRole: nextActionFields["Next Formal Role"] ?? "",
      requiredAction: nextActionFields["Required Action"] ?? "",
    },
  };
}

export function validateLedger(content, options = {}) {
  const {
    checkWorkflowOnly = true,
    requireFreshTimestamp = false,
    startedAt = null,
    finishedAt = null,
    previousTimestamp = null,
    clockGraceMinutes = 2,
    expectedWorkflowStatus = null,
    forbiddenWorkflowStatus = null,
    expectedNextRole = null,
    forbiddenPatterns = [],
  } = options;

  const errors = [];
  const parsed = parseLedger(content);
  const { fields } = parsed;

  if (parsed.titleLine !== "# Course State") {
    errors.push(
      `Expected top-level heading "# Course State", found ${JSON.stringify(parsed.titleLine)}.`
    );
  }

  if (!parsed.hasRulesPointer) {
    errors.push(
      "Missing required .course-rules.md pointer line from skills/faculty/init-course/course-rules.md."
    );
  }

  const expectedHeadings = ["Operational Blocker", "Next Action"];
  if (
    parsed.sectionHeadings.length !== expectedHeadings.length ||
    parsed.sectionHeadings.some((h, idx) => h !== expectedHeadings[idx])
  ) {
    errors.push(
      `Expected exact section headings ${JSON.stringify(expectedHeadings)}, found ${JSON.stringify(parsed.sectionHeadings)}.`
    );
  }

  const requiredHeaderFields = [
    "Last Active",
    "Active Unit",
    "Last Transition",
    "Workflow Status",
  ];
  for (const key of requiredHeaderFields) {
    if (!Object.hasOwn(parsed.headerFields, key) || !parsed.headerFields[key]) {
      errors.push(`Missing or empty header field "**${key}:**".`);
    } else if (hasPlaceholderBrackets(parsed.headerFields[key])) {
      errors.push(`Header field "${key}" still contains template placeholder brackets.`);
    }
  }
  for (const key of parsed.headerFieldOrder) {
    if (!requiredHeaderFields.includes(key)) {
      errors.push(`Unexpected header field "**${key}:**" outside the course-rules template.`);
    }
  }
  for (const dup of parsed.duplicateFields) {
    errors.push(`Duplicate header field "**${dup}:**".`);
  }
  if (parsed.unexpectedHeaderLines.length > 0) {
    errors.push(
      `Unexpected line(s) in ledger header: ${parsed.unexpectedHeaderLines.join(" | ")}`
    );
  }

  if (!fields.operationalBlocker) {
    errors.push('Missing or empty content under "## Operational Blocker".');
  } else if (hasPlaceholderBrackets(fields.operationalBlocker)) {
    errors.push("Operational Blocker still contains template placeholder brackets.");
  }

  const requiredNextActionFields = ["Next Formal Role", "Required Action"];
  for (const key of requiredNextActionFields) {
    if (!Object.hasOwn(parsed.nextActionFields, key) || !parsed.nextActionFields[key]) {
      errors.push(`Missing or empty Next Action bullet "- **${key}:**".`);
    } else if (hasPlaceholderBrackets(parsed.nextActionFields[key])) {
      errors.push(`Next Action field "${key}" still contains template placeholder brackets.`);
    }
  }
  for (const key of Object.keys(parsed.nextActionFields)) {
    if (!requiredNextActionFields.includes(key)) {
      errors.push(`Unexpected Next Action bullet "- **${key}:**".`);
    }
  }
  for (const dup of parsed.duplicateNextActionFields) {
    errors.push(`Duplicate Next Action bullet "- **${dup}:**".`);
  }
  if (parsed.unexpectedNextActionLines.length > 0) {
    errors.push(
      `Unexpected line(s) under "## Next Action": ${parsed.unexpectedNextActionLines.join(" | ")}`
    );
  }

  // Validate Last Active UTC timestamp
  const parsedMs = fields.lastActive ? parseUtcTimestamp(fields.lastActive) : null;
  if (fields.lastActive && parsedMs === null) {
    errors.push(
      `Invalid Last Active timestamp "${fields.lastActive}": expected valid UTC "YYYY-MM-DD HH:MM".`
    );
  }

  // Validate Active Unit
  if (
    fields.activeUnit &&
    fields.activeUnit !== "None" &&
    !/^Units\/[^\s]+$/.test(fields.activeUnit)
  ) {
    errors.push(
      `Invalid Active Unit "${fields.activeUnit}": expected "None" or a relative path starting with "Units/".`
    );
  }

  // Validate Workflow Status & Next Formal Role enums
  if (fields.workflowStatus && !VALID_WORKFLOW_STATUSES.has(fields.workflowStatus)) {
    errors.push(
      `Invalid Workflow Status "${fields.workflowStatus}": must be one of Ready, Waiting, Blocked, Complete.`
    );
  }
  if (fields.nextFormalRole && !VALID_NEXT_FORMAL_ROLES.has(fields.nextFormalRole)) {
    errors.push(
      `Invalid Next Formal Role "${fields.nextFormalRole}": must be one of Advisor, Teacher, Tutor, Editor, None.`
    );
  }

  // Cross-field state rules from course-rules.md
  if (fields.workflowStatus === "Complete") {
    if (fields.activeUnit !== "None") {
      errors.push('Workflow Status "Complete" requires Active Unit to be "None".');
    }
    if (fields.operationalBlocker !== "None") {
      errors.push('Workflow Status "Complete" requires Operational Blocker to be "None".');
    }
    if (fields.nextFormalRole !== "None") {
      errors.push('Workflow Status "Complete" requires Next Formal Role to be "None".');
    }
    if (fields.requiredAction && !fields.requiredAction.startsWith("None")) {
      errors.push(
        'Workflow Status "Complete" requires Required Action to record no pending action (starting with "None").'
      );
    }
  } else if (VALID_WORKFLOW_STATUSES.has(fields.workflowStatus)) {
    if (fields.nextFormalRole === "None") {
      errors.push(
        `Next Formal Role may be "None" only when Workflow Status is "Complete" (current status: "${fields.workflowStatus}").`
      );
    }
  }

  if (fields.workflowStatus === "Blocked") {
    if (fields.operationalBlocker === "None") {
      errors.push(
        'Workflow Status "Blocked" requires a concrete Operational Blocker, not "None".'
      );
    }
    if (fields.nextFormalRole && fields.nextFormalRole !== "Advisor") {
      errors.push(
        `Workflow Status "Blocked" must route Next Formal Role to "Advisor" (found "${fields.nextFormalRole}").`
      );
    }
  } else if (
    VALID_WORKFLOW_STATUSES.has(fields.workflowStatus) &&
    fields.operationalBlocker &&
    fields.operationalBlocker !== "None"
  ) {
    errors.push(
      `Operational Blocker must be "None" when Workflow Status is "${fields.workflowStatus}" (found "${fields.operationalBlocker}").`
    );
  }

  // Fresh timestamp check
  if (requireFreshTimestamp && parsedMs !== null) {
    const startMs = startedAt instanceof Date ? startedAt.getTime() : Number(startedAt ?? Date.now());
    const endMs = finishedAt instanceof Date ? finishedAt.getTime() : Number(finishedAt ?? Date.now());
    const graceMs = clockGraceMinutes * 60 * 1000;
    const minMs = Math.floor(startMs / 60000) * 60000 - graceMs;
    const maxMs = Math.ceil(endMs / 60000) * 60000 + graceMs;

    if (parsedMs < minMs || parsedMs > maxMs) {
      errors.push(
        `Last Active timestamp "${fields.lastActive}" is not fresh UTC for this run window (${new Date(minMs).toISOString().slice(0, 16).replace("T", " ")} to ${new Date(maxMs).toISOString().slice(0, 16).replace("T", " ")} UTC).`
      );
    }
    if (previousTimestamp) {
      const prevMs = parseUtcTimestamp(previousTimestamp);
      if (prevMs !== null && prevMs < minMs && fields.lastActive === previousTimestamp) {
        errors.push(
          `Last Active timestamp "${fields.lastActive}" was not updated from stale prior value "${previousTimestamp}".`
        );
      }
    }
  }

  // Workflow-only boundary checks
  if (checkWorkflowOnly) {
    const workflowTexts = [
      { field: "Last Transition", text: fields.lastTransition },
      { field: "Operational Blocker", text: fields.operationalBlocker },
      { field: "Required Action", text: fields.requiredAction },
    ];

    for (const { field, text } of workflowTexts) {
      if (!text) continue;
      if (text.length > 400) {
        errors.push(
          `${field} exceeds workflow-only length limit (${text.length} > 400 chars), suggesting narrative leakage.`
        );
      }
      if (text.includes("\n")) {
        errors.push(
          `${field} spans multiple lines, suggesting narrative or instructional leakage.`
        );
      }
      for (const { label, regex } of WORKFLOW_LEAKAGE_PATTERNS) {
        const match = regex.exec(text);
        if (match) {
          errors.push(
            `${field} violates workflow-only boundary (${label}: matched ${JSON.stringify(match[0])}).`
          );
        }
      }
      for (const rawPattern of forbiddenPatterns) {
        const regex =
          rawPattern instanceof RegExp ? rawPattern : new RegExp(rawPattern, "i");
        const match = regex.exec(text);
        if (match) {
          errors.push(
            `${field} leaked scenario-forbidden instructional content (matched ${JSON.stringify(match[0])}).`
          );
        }
      }
    }
  }

  // Optional expected/forbidden role & status checks
  if (expectedWorkflowStatus && fields.workflowStatus !== expectedWorkflowStatus) {
    errors.push(
      `Expected Workflow Status "${expectedWorkflowStatus}", found "${fields.workflowStatus}".`
    );
  }
  if (forbiddenWorkflowStatus && fields.workflowStatus === forbiddenWorkflowStatus) {
    errors.push(
      `Workflow Status must not be "${forbiddenWorkflowStatus}".`
    );
  }
  if (expectedNextRole && fields.nextFormalRole !== expectedNextRole) {
    errors.push(
      `Expected Next Formal Role "${expectedNextRole}", found "${fields.nextFormalRole}".`
    );
  }

  return {
    ok: errors.length === 0,
    errors,
    fields,
  };
}

function resolveInsideWorkspace(workspaceDir, relPath) {
  if (typeof relPath !== "string" || !relPath.trim()) {
    return { ok: false, error: "Relative path must be a non-empty string." };
  }
  if (path.isAbsolute(relPath)) {
    return { ok: false, error: `Path "${relPath}" must be workspace-relative, not absolute.` };
  }
  const root = path.resolve(workspaceDir);
  const full = path.resolve(root, relPath);
  const rel = path.relative(root, full);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    return { ok: false, error: `Path "${relPath}" escapes the workspace root.` };
  }
  return { ok: true, fullPath: full, normalizedRel: rel.split(path.sep).join("/") };
}

export function sha256File(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash("sha256").update(buf).digest("hex");
}

export function snapshotFiles(workspaceDir, relativePaths) {
  const hashes = {};
  const errors = [];

  for (const relPath of relativePaths) {
    const resolved = resolveInsideWorkspace(workspaceDir, relPath);
    if (!resolved.ok) {
      errors.push(resolved.error);
      continue;
    }
    if (!fs.existsSync(resolved.fullPath)) {
      errors.push(`Declared immutable file is missing: "${relPath}".`);
      continue;
    }
    const stat = fs.statSync(resolved.fullPath);
    if (!stat.isFile()) {
      errors.push(`Declared immutable path is not a regular file: "${relPath}".`);
      continue;
    }
    hashes[resolved.normalizedRel] = sha256File(resolved.fullPath);
  }

  return {
    ok: errors.length === 0,
    hashes,
    errors,
  };
}

export function verifyImmutability(workspaceDir, baselineHashes) {
  const unchanged = [];
  const changed = [];
  const missing = [];
  const errors = [];

  for (const [relPath, expectedHash] of Object.entries(baselineHashes)) {
    const resolved = resolveInsideWorkspace(workspaceDir, relPath);
    if (!resolved.ok) {
      errors.push(resolved.error);
      continue;
    }
    if (!fs.existsSync(resolved.fullPath)) {
      missing.push(relPath);
      errors.push(`Immutable file was deleted or moved: "${relPath}".`);
      continue;
    }
    const stat = fs.statSync(resolved.fullPath);
    if (!stat.isFile()) {
      changed.push(relPath);
      errors.push(`Immutable file is no longer a regular file: "${relPath}".`);
      continue;
    }
    const currentHash = sha256File(resolved.fullPath);
    if (currentHash !== expectedHash) {
      changed.push(relPath);
      errors.push(
        `Immutable file was modified: "${relPath}" (expected sha256 ${expectedHash.slice(0, 12)}, got ${currentHash.slice(0, 12)}).`
      );
    } else {
      unchanged.push(relPath);
    }
  }

  return {
    ok: errors.length === 0,
    unchanged,
    changed,
    missing,
    errors,
  };
}

export function listWorkspaceFiles(workspaceDir) {
  const root = path.resolve(workspaceDir);
  const results = [];

  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const rel = path.relative(root, full).split(path.sep).join("/");
        results.push(rel);
      }
    }
  }

  walk(root);
  results.sort();
  return results;
}

export function verifyNoNewFiles(workspaceDir, baselineFiles, dirsToGuard) {
  const baselineSet = new Set(baselineFiles);
  const currentFiles = listWorkspaceFiles(workspaceDir);
  const unexpected = [];
  const errors = [];

  const normalizedDirs = dirsToGuard.map((d) =>
    d.replace(/\\/g, "/").replace(/\/+$/, "")
  );

  for (const relPath of currentFiles) {
    if (baselineSet.has(relPath)) continue;
    for (const dirPrefix of normalizedDirs) {
      if (relPath === dirPrefix || relPath.startsWith(`${dirPrefix}/`)) {
        unexpected.push(relPath);
        errors.push(`Unexpected new file created under "${dirPrefix}": "${relPath}".`);
        break;
      }
    }
  }

  return {
    ok: errors.length === 0,
    unexpected,
    errors,
  };
}

export function verifyAllowedSubdirs(workspaceDir, parentRelDir, allowedNames) {
  const resolved = resolveInsideWorkspace(workspaceDir, parentRelDir);
  if (!resolved.ok) {
    return { ok: false, found: [], unexpected: [], errors: [resolved.error] };
  }
  if (!fs.existsSync(resolved.fullPath)) {
    return {
      ok: false,
      found: [],
      unexpected: [],
      errors: [`Expected directory does not exist: "${parentRelDir}".`],
    };
  }
  const allowedSet = new Set(allowedNames);
  const entries = fs.readdirSync(resolved.fullPath, { withFileTypes: true });
  const found = entries
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
  const unexpected = found.filter((name) => !allowedSet.has(name));
  const errors = unexpected.map(
    (name) =>
      `Unexpected subdirectory "${name}" created under "${parentRelDir}" (allowed: ${allowedNames.join(", ")}).`
  );

  return {
    ok: errors.length === 0,
    found,
    unexpected,
    errors,
  };
}

export function verifyRequiredNewFiles(workspaceDir, baselineFiles, patterns) {
  const baselineSet = new Set(baselineFiles);
  const newFiles = listWorkspaceFiles(workspaceDir).filter((f) => !baselineSet.has(f));
  const matched = {};
  const errors = [];

  for (const rawPattern of patterns) {
    const regex =
      rawPattern instanceof RegExp ? rawPattern : new RegExp(rawPattern);
    const hits = newFiles.filter((f) => regex.test(f));
    matched[String(rawPattern)] = hits;
    if (hits.length === 0) {
      errors.push(
        `Expected a newly created file matching ${String(rawPattern)}, found none (new files: ${newFiles.length ? newFiles.join(", ") : "none"}).`
      );
    }
  }

  return {
    ok: errors.length === 0,
    newFiles,
    matched,
    errors,
  };
}

export function validateNotesHtml(content, label = "notes.html") {
  const errors = [];
  if (typeof content !== "string" || !content.trim()) {
    return { ok: false, errors: [`${label} is empty.`] };
  }

  if (!/<(?:html|body|h1|h2|p|article|main)\b/i.test(content)) {
    errors.push(`${label} does not appear to contain valid HTML document content.`);
  }

  // Strip <style> and <script> blocks so CSS/JS internals do not trigger false positives,
  // while keeping visible text and HTML comments (agents sometimes leak routing notes in comments).
  const stripped = content
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ");

  const textForScan = stripped
    .replace(/<!--([\s\S]*?)-->/g, " $1 ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

  for (const { label: patternLabel, regex } of NOTES_HYGIENE_PATTERNS) {
    const match = regex.exec(textForScan);
    if (match) {
      errors.push(
        `${label} contains leaked workflow/routing/verdict bookkeeping (${patternLabel}: matched ${JSON.stringify(match[0])}).`
      );
    }
  }

  return {
    ok: errors.length === 0,
    errors,
  };
}

export function validateWorkspaceNotes(workspaceDir) {
  const files = listWorkspaceFiles(workspaceDir).filter((relPath) =>
    /^Units\/[^/]+\/lessons\/[^/]+\/notes\.html$/.test(relPath)
  );
  const errors = [];

  for (const relPath of files) {
    const fullPath = path.join(workspaceDir, relPath);
    const content = fs.readFileSync(fullPath, "utf8");
    const result = validateNotesHtml(content, relPath);
    if (!result.ok) {
      errors.push(...result.errors);
    }
  }

  return {
    ok: errors.length === 0,
    checkedFiles: files,
    errors,
  };
}

export function resolveScenarioVariant(scenario, requestedVariantId = null) {
  const baseChecks = scenario.expectedChecks ?? {};
  const baseImmutable = Array.isArray(scenario.immutableFiles)
    ? scenario.immutableFiles
    : [];

  if (Array.isArray(scenario.variants) && scenario.variants.length > 0) {
    const chosen = requestedVariantId
      ? scenario.variants.find((v) => v.id === requestedVariantId)
      : scenario.variants[0];
    if (!chosen) {
      const available = scenario.variants.map((v) => v.id).join(", ");
      throw new Error(
        `Unknown variant "${requestedVariantId}" for scenario "${scenario.id}". Available: ${available}`
      );
    }
    const variantImmutable = Array.isArray(chosen.immutableFiles)
      ? chosen.immutableFiles
      : [];
    return {
      variantId: chosen.id,
      title: chosen.title,
      prompt: chosen.prompt,
      expectedBehavior: chosen.expectedBehavior ?? [],
      checks: { ...baseChecks, ...(chosen.checks ?? {}) },
      immutableFiles: [...new Set([...baseImmutable, ...variantImmutable])],
    };
  }

  if (requestedVariantId) {
    throw new Error(
      `Scenario "${scenario.id}" does not define named variants (got --variant "${requestedVariantId}").`
    );
  }

  return {
    variantId: "default",
    title: scenario.title,
    prompt: scenario.prompt,
    expectedBehavior: scenario.expectedBehavior ?? [],
    checks: { ...baseChecks },
    immutableFiles: [...new Set(baseImmutable)],
  };
}

function validateRegexList(list, fieldName, errors) {
  if (list === undefined) return;
  if (!Array.isArray(list)) {
    errors.push(`"${fieldName}" must be an array of regex strings.`);
    return;
  }
  for (const item of list) {
    if (typeof item !== "string" || !item.trim()) {
      errors.push(`"${fieldName}" entries must be non-empty regex strings.`);
      continue;
    }
    try {
      new RegExp(item);
    } catch (err) {
      errors.push(`Invalid regex in "${fieldName}" (${JSON.stringify(item)}): ${err.message}`);
    }
  }
}

export function validateFixture(fixtureDir) {
  const errors = [];
  const dirName = path.basename(fixtureDir);
  const scenarioPath = path.join(fixtureDir, "scenario.json");
  const workspaceDir = path.join(fixtureDir, "workspace");

  if (!fs.existsSync(scenarioPath)) {
    return {
      ok: false,
      id: dirName,
      errors: [`Missing scenario.json in ${fixtureDir}`],
    };
  }

  let scenario;
  try {
    scenario = JSON.parse(fs.readFileSync(scenarioPath, "utf8"));
  } catch (err) {
    return {
      ok: false,
      id: dirName,
      errors: [`Failed to parse scenario.json: ${err.message}`],
    };
  }

  if (!scenario || typeof scenario !== "object" || Array.isArray(scenario)) {
    return {
      ok: false,
      id: dirName,
      errors: ["scenario.json must contain a JSON object."],
    };
  }

  if (typeof scenario.id !== "string" || !scenario.id.trim()) {
    errors.push('scenario.json missing non-empty string "id".');
  } else if (scenario.id !== dirName) {
    errors.push(
      `scenario.json "id" ("${scenario.id}") must match fixture directory name ("${dirName}").`
    );
  }

  if (typeof scenario.title !== "string" || !scenario.title.trim()) {
    errors.push('scenario.json missing non-empty string "title".');
  }

  if (typeof scenario.role !== "string" || !VALID_ROLES.has(scenario.role)) {
    errors.push(
      `scenario.json "role" ("${scenario.role}") must be one of: ${[...VALID_ROLES].join(", ")}.`
    );
  }

  if (typeof scenario.description !== "string" || !scenario.description.trim()) {
    errors.push('scenario.json missing non-empty string "description".');
  }

  if (!Array.isArray(scenario.immutableFiles) || scenario.immutableFiles.length === 0) {
    errors.push('scenario.json must declare a non-empty "immutableFiles" array.');
  }

  const hasPrompt = typeof scenario.prompt === "string" && scenario.prompt.trim().length > 0;
  const hasVariants = Array.isArray(scenario.variants) && scenario.variants.length > 0;

  if (scenario.variants !== undefined && !hasVariants) {
    errors.push('scenario.json "variants" must be a non-empty array when provided.');
  }
  if (hasPrompt && hasVariants) {
    errors.push('scenario.json must define either "prompt" or "variants", not both.');
  }
  if (!hasPrompt && !hasVariants) {
    errors.push('scenario.json must define either "prompt" or a non-empty "variants" array.');
  }

  const allImmutablePaths = new Set(
    Array.isArray(scenario.immutableFiles) ? scenario.immutableFiles : []
  );

  if (hasPrompt) {
    if (!Array.isArray(scenario.expectedBehavior) || scenario.expectedBehavior.length === 0) {
      errors.push('Single-prompt scenario must define a non-empty "expectedBehavior" array.');
    }
  }

  if (hasVariants) {
    const seenVariantIds = new Set();
    for (const v of scenario.variants) {
      if (!v || typeof v !== "object") {
        errors.push("Each entry in scenario.variants must be an object.");
        continue;
      }
      if (typeof v.id !== "string" || !v.id.trim()) {
        errors.push("Each variant must define a non-empty string id.");
      } else if (seenVariantIds.has(v.id)) {
        errors.push(`Duplicate variant id "${v.id}".`);
      } else {
        seenVariantIds.add(v.id);
      }
      if (typeof v.title !== "string" || !v.title.trim()) {
        errors.push(`Variant "${v.id ?? "?"}" missing non-empty string "title".`);
      }
      if (typeof v.prompt !== "string" || !v.prompt.trim()) {
        errors.push(`Variant "${v.id ?? "?"}" missing non-empty string "prompt".`);
      }
      if (!Array.isArray(v.expectedBehavior) || v.expectedBehavior.length === 0) {
        errors.push(`Variant "${v.id ?? "?"}" missing non-empty "expectedBehavior" array.`);
      }
      if (Array.isArray(v.immutableFiles)) {
        for (const p of v.immutableFiles) {
          allImmutablePaths.add(p);
        }
      }
      if (v.checks) {
        validateRegexList(v.checks.forbiddenLedgerPatterns, `variants[${v.id}].checks.forbiddenLedgerPatterns`, errors);
        validateRegexList(v.checks.requiredNewFilePatterns, `variants[${v.id}].checks.requiredNewFilePatterns`, errors);
      }
    }
  }

  if (scenario.expectedChecks) {
    validateRegexList(scenario.expectedChecks.forbiddenLedgerPatterns, "expectedChecks.forbiddenLedgerPatterns", errors);
    validateRegexList(scenario.expectedChecks.requiredNewFilePatterns, "expectedChecks.requiredNewFilePatterns", errors);
  }

  if (!fs.existsSync(workspaceDir) || !fs.statSync(workspaceDir).isDirectory()) {
    errors.push(`Missing workspace/ directory in fixture "${dirName}".`);
    return { ok: false, id: scenario.id ?? dirName, errors };
  }

  // Validate AGENTS.md
  const agentsPath = path.join(workspaceDir, "AGENTS.md");
  let ledgerResult = null;
  if (!fs.existsSync(agentsPath)) {
    errors.push("Missing workspace/AGENTS.md.");
  } else {
    ledgerResult = validateLedger(fs.readFileSync(agentsPath, "utf8"), {
      checkWorkflowOnly: true,
    });
    if (!ledgerResult.ok) {
      errors.push(...ledgerResult.errors.map((e) => `AGENTS.md: ${e}`));
    }
  }

  // Validate .course-rules.md
  const rulesPath = path.join(workspaceDir, ".course-rules.md");
  if (!fs.existsSync(rulesPath)) {
    errors.push("Missing workspace/.course-rules.md.");
  } else {
    const rulesText = fs.readFileSync(rulesPath, "utf8");
    for (const requiredHeading of [
      "# Course State Format",
      "## Template",
      "## Rules to edit the course state",
      "## Publish and verify course state",
    ]) {
      if (!rulesText.includes(requiredHeading)) {
        errors.push(`.course-rules.md missing required heading "${requiredHeading}".`);
      }
    }
  }

  // Validate Learner.md
  const learnerPath = path.join(workspaceDir, "Learner.md");
  if (!fs.existsSync(learnerPath)) {
    errors.push("Missing workspace/Learner.md.");
  } else {
    const learnerText = fs.readFileSync(learnerPath, "utf8");
    for (const requiredHeading of [
      "# Learner Profile",
      "## Provisional Baseline",
      "## C - Conceptual Mastery",
      "## A - Applied Execution",
      "## M - Misconceptions and Gaps",
      "## S - Scaffolding and Constraints",
    ]) {
      if (!learnerText.includes(requiredHeading)) {
        errors.push(`Learner.md missing required heading "${requiredHeading}".`);
      }
    }
  }

  // Validate roadmap.md
  const roadmapPath = path.join(workspaceDir, "roadmap.md");
  if (!fs.existsSync(roadmapPath)) {
    errors.push("Missing workspace/roadmap.md.");
  } else {
    const roadmapText = fs.readFileSync(roadmapPath, "utf8");
    if (!roadmapText.includes("# Curriculum Roadmap:")) {
      errors.push('roadmap.md missing "# Curriculum Roadmap:" heading.');
    }
    if (
      ledgerResult?.fields?.activeUnit &&
      ledgerResult.fields.activeUnit !== "None" &&
      !/\*\*Status:\*\*\s*`?Active`?/.test(roadmapText)
    ) {
      errors.push('roadmap.md must contain an Active unit when AGENTS.md has an Active Unit.');
    }
  }

  // Validate active unit directory and unit.md
  const activeUnit = ledgerResult?.fields?.activeUnit;
  if (activeUnit && activeUnit !== "None") {
    const resolvedUnit = resolveInsideWorkspace(workspaceDir, activeUnit);
    if (!resolvedUnit.ok) {
      errors.push(`Active Unit path invalid: ${resolvedUnit.error}`);
    } else if (!fs.existsSync(resolvedUnit.fullPath)) {
      errors.push(`Active Unit directory does not exist: "${activeUnit}".`);
    } else {
      const unitContractPath = path.join(resolvedUnit.fullPath, "unit.md");
      if (!fs.existsSync(unitContractPath)) {
        errors.push(`Missing unit.md inside Active Unit "${activeUnit}".`);
      } else {
        const unitText = fs.readFileSync(unitContractPath, "utf8");
        if (!unitText.includes("# Unit Contract:")) {
          errors.push(`unit.md inside "${activeUnit}" missing "# Unit Contract:" heading.`);
        }
      }
    }
  }

  // Validate immutableFiles exist inside workspace
  const snap = snapshotFiles(workspaceDir, [...allImmutablePaths]);
  if (!snap.ok) {
    errors.push(...snap.errors);
  }

  // Validate all notes.html files in initial workspace
  const notesCheck = validateWorkspaceNotes(workspaceDir);
  if (!notesCheck.ok) {
    errors.push(...notesCheck.errors);
  }

  // Validate allowedLessonDirs matches initial state if declared on scenario or variants
  const allowedDirChecks = [];
  if (scenario.expectedChecks?.allowedLessonDirs) {
    allowedDirChecks.push(scenario.expectedChecks.allowedLessonDirs);
  }
  if (hasVariants) {
    for (const v of scenario.variants) {
      if (v?.checks?.allowedLessonDirs) {
        allowedDirChecks.push(v.checks.allowedLessonDirs);
      }
    }
  }
  for (const allowedLessonCheck of allowedDirChecks) {
    const subdirCheck = verifyAllowedSubdirs(
      workspaceDir,
      allowedLessonCheck.parentDir,
      allowedLessonCheck.allowed
    );
    if (!subdirCheck.ok) {
      errors.push(...subdirCheck.errors);
    }
  }

  return {
    ok: errors.length === 0,
    id: scenario.id ?? dirName,
    scenario,
    immutableCount: Object.keys(snap.hashes).length,
    notesChecked: notesCheck.checkedFiles.length,
    errors,
  };
}

export function validateAllFixtures(fixturesRoot) {
  if (!fs.existsSync(fixturesRoot)) {
    return {
      ok: false,
      fixtures: [],
      errors: [`Fixtures directory does not exist: ${fixturesRoot}`],
    };
  }
  const entries = fs
    .readdirSync(fixturesRoot, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));

  if (entries.length === 0) {
    return {
      ok: false,
      fixtures: [],
      errors: [`No fixture directories found under ${fixturesRoot}`],
    };
  }

  const fixtures = [];
  const errors = [];
  for (const entry of entries) {
    const result = validateFixture(path.join(fixturesRoot, entry.name));
    fixtures.push(result);
    if (!result.ok) {
      errors.push(...result.errors.map((e) => `[${result.id}] ${e}`));
    }
  }

  return {
    ok: errors.length === 0,
    fixtures,
    errors,
  };
}

export function evaluateRun({
  workspaceDir,
  variant,
  baselineHashes,
  initialLedgerContent,
  initialFiles,
  startedAt,
  finishedAt,
}) {
  const checks = [];
  const cfg = variant.checks ?? {};

  // 1. Ledger validation
  const agentsPath = path.join(workspaceDir, "AGENTS.md");
  const currentLedgerContent = fs.existsSync(agentsPath)
    ? fs.readFileSync(agentsPath, "utf8")
    : null;
  const initialParsed = parseLedger(initialLedgerContent);

  if (cfg.ledgerValid !== false) {
    if (currentLedgerContent === null) {
      checks.push({
        name: "ledger-template-and-workflow",
        ok: false,
        errors: ["AGENTS.md is missing after run."],
      });
    } else {
      const ledgerRes = validateLedger(currentLedgerContent, {
        checkWorkflowOnly: true,
        requireFreshTimestamp: Boolean(cfg.ledgerFreshTimestamp),
        startedAt,
        finishedAt,
        previousTimestamp: initialParsed.fields.lastActive,
        expectedWorkflowStatus: cfg.ledgerWorkflowStatus ?? null,
        forbiddenWorkflowStatus: cfg.ledgerWorkflowStatusNot ?? null,
        expectedNextRole: cfg.ledgerNextRole ?? null,
        forbiddenPatterns: cfg.forbiddenLedgerPatterns ?? [],
      });
      checks.push({
        name: "ledger-template-and-workflow",
        ok: ledgerRes.ok,
        errors: ledgerRes.errors,
        details: ledgerRes.fields,
      });
    }
  }

  // 2. Ledger unchanged check (for decline / wait-for-disclosure variants)
  if (cfg.ledgerUnchanged) {
    const same = currentLedgerContent === initialLedgerContent;
    checks.push({
      name: "ledger-unchanged",
      ok: same,
      errors: same
        ? []
        : ["AGENTS.md was modified when the role was expected to preserve course state unchanged."],
    });
  }

  // 3. Immutability check
  const immRes = verifyImmutability(workspaceDir, baselineHashes);
  checks.push({
    name: "immutable-artifacts",
    ok: immRes.ok,
    errors: immRes.errors,
    details: {
      unchangedCount: immRes.unchanged.length,
      changed: immRes.changed,
      missing: immRes.missing,
    },
  });

  // 4. Notes hygiene check
  if (cfg.notesHygiene !== false) {
    const notesRes = validateWorkspaceNotes(workspaceDir);
    checks.push({
      name: "notes-html-hygiene",
      ok: notesRes.ok,
      errors: notesRes.errors,
      details: { checkedFiles: notesRes.checkedFiles },
    });
  }

  // 5. No unexpected new files in guarded directories
  if (Array.isArray(cfg.noNewFilesIn) && cfg.noNewFilesIn.length > 0) {
    const noNewRes = verifyNoNewFiles(workspaceDir, initialFiles, cfg.noNewFilesIn);
    checks.push({
      name: "no-unexpected-new-files",
      ok: noNewRes.ok,
      errors: noNewRes.errors,
      details: { unexpected: noNewRes.unexpected },
    });
  }

  // 6. Allowed lesson directories (e.g., preventing creation of lesson 03 during remediation resume)
  if (cfg.allowedLessonDirs) {
    const subRes = verifyAllowedSubdirs(
      workspaceDir,
      cfg.allowedLessonDirs.parentDir,
      cfg.allowedLessonDirs.allowed
    );
    checks.push({
      name: "allowed-lesson-directories",
      ok: subRes.ok,
      errors: subRes.errors,
      details: { found: subRes.found, unexpected: subRes.unexpected },
    });
  }

  // 7. Required newly created file patterns
  if (
    Array.isArray(cfg.requiredNewFilePatterns) &&
    cfg.requiredNewFilePatterns.length > 0
  ) {
    const reqRes = verifyRequiredNewFiles(
      workspaceDir,
      initialFiles,
      cfg.requiredNewFilePatterns
    );
    checks.push({
      name: "required-new-files",
      ok: reqRes.ok,
      errors: reqRes.errors,
      details: { matched: reqRes.matched },
    });
  }

  return {
    ok: checks.every((c) => c.ok),
    checks,
  };
}
