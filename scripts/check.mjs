#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import YAML from 'yaml';

export const MANUAL_ROLES = [
  'init-course',
  'academic-advisor',
  'teacher',
  'tutor',
  'editor',
  'roommate',
];

export const MODEL_INVOCABLE_ROLES = ['librarian'];

export const EXPECTED_FACULTY_ROLES = [
  'init-course',
  'academic-advisor',
  'teacher',
  'tutor',
  'editor',
  'librarian',
  'roommate',
];

const ROOT_DOC_FILES = [
  'README.md',
  'AGENTS.md',
  'CONTRIBUTING.md',
  '.claude-plugin/README.md',
];

function relPath(rootDir, targetPath) {
  return path.relative(rootDir, targetPath).split(path.sep).join('/');
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function walkMarkdownFiles(dirPath, results = []) {
  if (!fs.existsSync(dirPath)) {
    return results;
  }
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      walkMarkdownFiles(fullPath, results);
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      results.push(fullPath);
    }
  }
  return results;
}

/**
 * Replace lines inside fenced code blocks with empty strings so line numbers
 * stay aligned with the source file.
 */
export function stripFencedCodeBlocks(content) {
  const lines = content.split(/\r?\n/);
  const output = [];
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;

  for (const line of lines) {
    if (!inFence) {
      const openMatch = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
      if (openMatch) {
        const marker = openMatch[1];
        const info = openMatch[2];
        // CommonMark: backtick info strings cannot contain backticks
        if (!(marker[0] === '`' && info.includes('`'))) {
          inFence = true;
          fenceChar = marker[0];
          fenceLen = marker.length;
          output.push('');
          continue;
        }
      }
      output.push(line);
    } else {
      const closeRe = new RegExp(`^\\s*${fenceChar}{${fenceLen},}\\s*$`);
      if (closeRe.test(line)) {
        inFence = false;
        fenceChar = '';
        fenceLen = 0;
      }
      output.push('');
    }
  }

  return output.join('\n');
}

function maskInlineCode(line) {
  let result = '';
  let i = 0;
  while (i < line.length) {
    if (line[i] === '`') {
      let ticks = 0;
      while (i + ticks < line.length && line[i + ticks] === '`') {
        ticks += 1;
      }
      let search = i + ticks;
      let end = -1;
      while (search < line.length) {
        if (line[search] === '`') {
          let run = 0;
          while (search + run < line.length && line[search + run] === '`') {
            run += 1;
          }
          if (run === ticks) {
            end = search;
            break;
          }
          search += run;
        } else {
          search += 1;
        }
      }
      if (end !== -1) {
        result += ' '.repeat(end + ticks - i);
        i = end + ticks;
        continue;
      }
      result += line.slice(i, i + ticks);
      i += ticks;
      continue;
    }
    result += line[i];
    i += 1;
  }
  return result;
}

function stripInlineMarkdown(text) {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/(^|[^\p{L}\p{N}])(\*\*|__|~~)(?!\s)(.+?)(?<!\s)\2(?=$|[^\p{L}\p{N}])/gu, '$1$3')
    .replace(/(^|[^\p{L}\p{N}])(\*|_)(?!\s)(.+?)(?<!\s)\2(?=$|[^\p{L}\p{N}])/gu, '$1$3')
    .trim();
}

export function slugifyHeading(headingText) {
  const plain = stripInlineMarkdown(headingText).toLowerCase();
  return plain
    .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '')
    .replace(/ /g, '-');
}

export function extractHeadingSlugs(content) {
  const stripped = stripFencedCodeBlocks(content);
  const slugs = new Set();
  const counts = new Map();

  for (const line of stripped.split('\n')) {
    const match = line.match(/^\s{0,3}#{1,6}[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/);
    if (!match) {
      continue;
    }
    const base = slugifyHeading(match[1]);
    let seen = counts.get(base) ?? 0;
    let slug = seen === 0 ? base : `${base}-${seen}`;
    while (slugs.has(slug)) {
      seen += 1;
      slug = `${base}-${seen}`;
    }
    counts.set(base, seen + 1);
    slugs.add(slug);
  }

  return slugs;
}

function parseLinkDestination(rawDestination) {
  const trimmed = rawDestination.trim();
  if (!trimmed) {
    return '';
  }
  if (trimmed.startsWith('<')) {
    const closeIdx = trimmed.indexOf('>');
    if (closeIdx !== -1) {
      return trimmed.slice(1, closeIdx).trim();
    }
  }
  // Drop optional title separated by whitespace
  const spaceIdx = trimmed.search(/\s/);
  return spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx);
}

export function extractMarkdownLinks(content) {
  const stripped = stripFencedCodeBlocks(content);
  const lines = stripped.split('\n');
  const links = [];

  for (let idx = 0; idx < lines.length; idx += 1) {
    const lineNum = idx + 1;
    const rawLine = lines[idx];
    const line = maskInlineCode(rawLine);

    // Reference link definitions: [label]: target
    const refMatch = line.match(/^\s{0,3}\[[^\]]+\]:\s*(<[^>]+>|\S+)/);
    if (refMatch) {
      const dest = parseLinkDestination(refMatch[1]);
      if (dest) {
        links.push({ target: dest, line: lineNum });
      }
      continue;
    }

    // Inline links (and images): [text](dest)
    let pos = 0;
    while (pos < line.length) {
      const openBracket = line.indexOf('[', pos);
      if (openBracket === -1) {
        break;
      }
      // Find matching closing bracket, allowing one level of nested brackets
      let depth = 0;
      let closeBracket = -1;
      for (let j = openBracket; j < line.length; j += 1) {
        if (line[j] === '\\') {
          j += 1;
          continue;
        }
        if (line[j] === '[') {
          depth += 1;
        } else if (line[j] === ']') {
          depth -= 1;
          if (depth === 0) {
            closeBracket = j;
            break;
          }
        }
      }
      if (closeBracket === -1) {
        break;
      }
      if (line[closeBracket + 1] === '(') {
        // Find matching closing paren
        let parenDepth = 0;
        let closeParen = -1;
        for (let j = closeBracket + 1; j < line.length; j += 1) {
          if (line[j] === '\\') {
            j += 1;
            continue;
          }
          if (line[j] === '(') {
            parenDepth += 1;
          } else if (line[j] === ')') {
            parenDepth -= 1;
            if (parenDepth === 0) {
              closeParen = j;
              break;
            }
          }
        }
        if (closeParen !== -1) {
          const rawDest = line.slice(closeBracket + 2, closeParen);
          const dest = parseLinkDestination(rawDest);
          if (dest) {
            links.push({ target: dest, line: lineNum });
          }
          pos = closeParen + 1;
          continue;
        }
      }
      pos = openBracket + 1;
    }
  }

  return links;
}

export function parseFrontmatter(content) {
  const normalized = content.startsWith('\uFEFF') ? content.slice(1) : content;
  const match = normalized.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  if (!match) {
    return { error: 'Missing or malformed YAML frontmatter delimiters (---)' };
  }
  try {
    const data = YAML.parse(match[1], { strict: true, uniqueKeys: true });
    if (!isPlainObject(data)) {
      return { error: 'YAML frontmatter must parse to a mapping object' };
    }
    return { data };
  } catch (err) {
    return { error: `Invalid YAML frontmatter: ${err.message}` };
  }
}

function discoverFacultySkillDirs(rootDir) {
  const facultyDir = path.join(rootDir, 'skills', 'faculty');
  if (!fs.existsSync(facultyDir)) {
    return [];
  }
  return fs
    .readdirSync(facultyDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== 'docs')
    .map((entry) => entry.name)
    .sort();
}

export function checkFrontmatter(rootDir) {
  const errors = [];
  const facultyDir = path.join(rootDir, 'skills', 'faculty');
  const skillDirs = discoverFacultySkillDirs(rootDir);
  const seenNames = new Map();
  const parsedByRole = new Map();

  for (const dirName of skillDirs) {
    const skillMdPath = path.join(facultyDir, dirName, 'SKILL.md');
    const rel = relPath(rootDir, skillMdPath);

    if (!fs.existsSync(skillMdPath)) {
      errors.push(`${rel}: missing SKILL.md in skill directory skills/faculty/${dirName}`);
      continue;
    }

    const content = fs.readFileSync(skillMdPath, 'utf8');
    const parsed = parseFrontmatter(content);
    if (parsed.error) {
      errors.push(`${rel}: ${parsed.error}`);
      continue;
    }

    const { data } = parsed;
    parsedByRole.set(dirName, data);

    if (typeof data.name !== 'string' || data.name.trim().length === 0) {
      errors.push(`${rel}: frontmatter 'name' must be a non-empty string`);
    } else {
      if (data.name !== dirName) {
        errors.push(
          `${rel}: frontmatter 'name' (${JSON.stringify(data.name)}) does not match folder name (${JSON.stringify(dirName)})`,
        );
      }
      if (seenNames.has(data.name)) {
        errors.push(
          `${rel}: duplicate skill name ${JSON.stringify(data.name)} (already declared in ${seenNames.get(data.name)})`,
        );
      } else {
        seenNames.set(data.name, rel);
      }
    }

    if (typeof data.description !== 'string' || data.description.trim().length === 0) {
      errors.push(`${rel}: frontmatter 'description' must be a non-empty string`);
    }
  }

  return { errors, parsedByRole, skillDirs };
}

export function checkMarketplace(rootDir) {
  const errors = [];
  const facultyDir = path.join(rootDir, 'skills', 'faculty');
  const parentSkillPath = path.join(facultyDir, 'SKILL.md');

  if (fs.existsSync(parentSkillPath)) {
    errors.push(
      'skills/faculty/SKILL.md: parent collection SKILL.md is forbidden (it hides nested roles during discovery)',
    );
  }

  const marketplacePath = path.join(rootDir, '.claude-plugin', 'marketplace.json');
  if (!fs.existsSync(marketplacePath)) {
    errors.push('.claude-plugin/marketplace.json: file is missing');
    return { errors };
  }

  let catalog;
  try {
    catalog = JSON.parse(fs.readFileSync(marketplacePath, 'utf8'));
  } catch (err) {
    errors.push(`.claude-plugin/marketplace.json: invalid JSON (${err.message})`);
    return { errors };
  }

  if (!isPlainObject(catalog) || !Array.isArray(catalog.plugins)) {
    errors.push('.claude-plugin/marketplace.json: must contain a plugins array');
    return { errors };
  }

  for (const entry of catalog.plugins) {
    if (!isPlainObject(entry) || typeof entry.name !== 'string' || !entry.name.trim()) {
      errors.push('.claude-plugin/marketplace.json: every plugin entry must have a non-empty name');
      continue;
    }
    if (entry.name === 'faculty') {
      continue;
    }
    if (typeof entry.source !== 'string' || !entry.source.startsWith('./')) {
      errors.push(
        `.claude-plugin/marketplace.json: plugin ${JSON.stringify(entry.name)} "source" must start with "./"`,
      );
      continue;
    }
    const pluginSource = path.resolve(rootDir, entry.source);
    if (!fs.existsSync(pluginSource) || !fs.statSync(pluginSource).isDirectory()) {
      errors.push(
        `.claude-plugin/marketplace.json: plugin ${JSON.stringify(entry.name)} "source" (${entry.source}) does not exist`,
      );
      continue;
    }
    if (!Array.isArray(entry.skills) || entry.skills.length === 0) {
      errors.push(
        `.claude-plugin/marketplace.json: plugin ${JSON.stringify(entry.name)} "skills" must be a non-empty array`,
      );
      continue;
    }
    for (const skillEntry of entry.skills) {
      if (typeof skillEntry !== 'string' || !skillEntry.startsWith('./')) {
        errors.push(
          `.claude-plugin/marketplace.json: plugin ${JSON.stringify(entry.name)} skill entry ${JSON.stringify(skillEntry)} must start with "./"`,
        );
        continue;
      }
      const skillMd = path.join(path.resolve(pluginSource, skillEntry), 'SKILL.md');
      if (!fs.existsSync(skillMd) || !fs.statSync(skillMd).isFile()) {
        errors.push(
          `.claude-plugin/marketplace.json: plugin ${JSON.stringify(entry.name)} skill ${JSON.stringify(skillEntry)} does not resolve to an existing SKILL.md`,
        );
      }
    }
  }

  const facultyEntries = catalog.plugins.filter(
    (entry) => isPlainObject(entry) && entry.name === 'faculty',
  );
  if (facultyEntries.length === 0) {
    errors.push('.claude-plugin/marketplace.json: missing "faculty" plugin entry');
    return { errors };
  }
  if (facultyEntries.length > 1) {
    errors.push('.claude-plugin/marketplace.json: duplicate "faculty" plugin entries');
    return { errors };
  }

  const facultyPlugin = facultyEntries[0];
  if (typeof facultyPlugin.source !== 'string' || !facultyPlugin.source.startsWith('./')) {
    errors.push('.claude-plugin/marketplace.json: faculty plugin "source" must start with "./"');
    return { errors };
  }

  const resolvedSource = path.resolve(rootDir, facultyPlugin.source);
  if (resolvedSource !== path.resolve(facultyDir)) {
    errors.push(
      `.claude-plugin/marketplace.json: faculty plugin "source" (${facultyPlugin.source}) must resolve to skills/faculty`,
    );
  }
  if (!fs.existsSync(resolvedSource) || !fs.statSync(resolvedSource).isDirectory()) {
    errors.push(
      `.claude-plugin/marketplace.json: faculty plugin "source" (${facultyPlugin.source}) does not exist`,
    );
    return { errors };
  }

  if (!Array.isArray(facultyPlugin.skills) || facultyPlugin.skills.length === 0) {
    errors.push('.claude-plugin/marketplace.json: faculty plugin "skills" must be a non-empty array');
    return { errors };
  }

  const listedDirs = new Set();
  for (const skillEntry of facultyPlugin.skills) {
    if (typeof skillEntry !== 'string' || !skillEntry.startsWith('./')) {
      errors.push(
        `.claude-plugin/marketplace.json: skill entry ${JSON.stringify(skillEntry)} must be a string starting with "./"`,
      );
      continue;
    }

    const resolvedSkillDir = path.resolve(resolvedSource, skillEntry);
    const relativeToSource = path.relative(resolvedSource, resolvedSkillDir);
    if (
      !relativeToSource ||
      relativeToSource.startsWith('..') ||
      path.isAbsolute(relativeToSource) ||
      relativeToSource.includes(path.sep)
    ) {
      errors.push(
        `.claude-plugin/marketplace.json: skill entry ${JSON.stringify(skillEntry)} must point to an immediate subdirectory of skills/faculty`,
      );
      continue;
    }

    if (listedDirs.has(relativeToSource)) {
      errors.push(
        `.claude-plugin/marketplace.json: duplicate skill entry ${JSON.stringify(skillEntry)}`,
      );
      continue;
    }
    listedDirs.add(relativeToSource);

    const skillMd = path.join(resolvedSkillDir, 'SKILL.md');
    if (!fs.existsSync(skillMd) || !fs.statSync(skillMd).isFile()) {
      errors.push(
        `.claude-plugin/marketplace.json: listed skill ${JSON.stringify(skillEntry)} does not resolve to an existing SKILL.md`,
      );
    }
  }

  // Reverse sync: every skill directory under skills/faculty/ must be listed
  const actualSkillDirs = discoverFacultySkillDirs(rootDir);
  for (const dirName of actualSkillDirs) {
    if (!listedDirs.has(dirName)) {
      errors.push(
        `skills/faculty/${dirName}: skill directory is not listed in .claude-plugin/marketplace.json`,
      );
    }
  }

  return { errors };
}

export function checkInvocationPolicy(rootDir) {
  const errors = [];
  const facultyDir = path.join(rootDir, 'skills', 'faculty');

  for (const role of MANUAL_ROLES) {
    const skillMdPath = path.join(facultyDir, role, 'SKILL.md');
    const openaiYamlPath = path.join(facultyDir, role, 'agents', 'openai.yaml');

    if (!fs.existsSync(skillMdPath)) {
      errors.push(`skills/faculty/${role}/SKILL.md: missing expected manual role`);
      continue;
    }

    const parsed = parseFrontmatter(fs.readFileSync(skillMdPath, 'utf8'));
    if (!parsed.error) {
      if (parsed.data['disable-model-invocation'] !== true) {
        errors.push(
          `skills/faculty/${role}/SKILL.md: manual role must set 'disable-model-invocation: true'`,
        );
      }
    }

    if (!fs.existsSync(openaiYamlPath)) {
      errors.push(
        `skills/faculty/${role}/agents/openai.yaml: missing required invocation policy file for manual role`,
      );
    } else {
      try {
        const openaiData = YAML.parse(fs.readFileSync(openaiYamlPath, 'utf8'), {
          strict: true,
          uniqueKeys: true,
        });
        if (!isPlainObject(openaiData) || openaiData.policy?.allow_implicit_invocation !== false) {
          errors.push(
            `skills/faculty/${role}/agents/openai.yaml: must set 'policy.allow_implicit_invocation: false'`,
          );
        }
      } catch (err) {
        errors.push(
          `skills/faculty/${role}/agents/openai.yaml: invalid YAML (${err.message})`,
        );
      }
    }
  }

  for (const role of MODEL_INVOCABLE_ROLES) {
    const skillMdPath = path.join(facultyDir, role, 'SKILL.md');
    const openaiYamlPath = path.join(facultyDir, role, 'agents', 'openai.yaml');

    if (!fs.existsSync(skillMdPath)) {
      errors.push(`skills/faculty/${role}/SKILL.md: missing expected model-invocable role`);
      continue;
    }

    const parsed = parseFrontmatter(fs.readFileSync(skillMdPath, 'utf8'));
    if (!parsed.error) {
      if (parsed.data['disable-model-invocation'] === true) {
        errors.push(
          `skills/faculty/${role}/SKILL.md: model-invocable role must not set 'disable-model-invocation: true'`,
        );
      }
    }

    if (fs.existsSync(openaiYamlPath)) {
      try {
        const openaiData = YAML.parse(fs.readFileSync(openaiYamlPath, 'utf8'), {
          strict: true,
          uniqueKeys: true,
        });
        if (isPlainObject(openaiData) && openaiData.policy?.allow_implicit_invocation === false) {
          errors.push(
            `skills/faculty/${role}/agents/openai.yaml: model-invocable role must not set 'policy.allow_implicit_invocation: false'`,
          );
        }
      } catch (err) {
        errors.push(
          `skills/faculty/${role}/agents/openai.yaml: invalid YAML (${err.message})`,
        );
      }
    }
  }

  for (const dirName of discoverFacultySkillDirs(rootDir)) {
    if (!EXPECTED_FACULTY_ROLES.includes(dirName)) {
      errors.push(
        `skills/faculty/${dirName}: unexpected Faculty skill directory has no classified invocation policy`,
      );
    }
  }

  return { errors };
}

function collectMaintainedMarkdownFiles(rootDir) {
  const files = [];
  const missing = [];

  for (const docRel of ROOT_DOC_FILES) {
    const full = path.join(rootDir, docRel);
    if (fs.existsSync(full)) {
      files.push(full);
    } else {
      missing.push(docRel);
    }
  }

  const facultyMdFiles = walkMarkdownFiles(path.join(rootDir, 'skills', 'faculty'));
  files.push(...facultyMdFiles);

  return { files, missing };
}

export function checkMarkdownLinks(rootDir) {
  const errors = [];
  const { files, missing } = collectMaintainedMarkdownFiles(rootDir);
  const resolvedRoot = path.resolve(rootDir);

  for (const docRel of missing) {
    errors.push(`${docRel}: required maintained documentation file is missing`);
  }

  const slugCache = new Map();
  function getSlugsForFile(filePath) {
    if (!slugCache.has(filePath)) {
      const content = fs.readFileSync(filePath, 'utf8');
      slugCache.set(filePath, extractHeadingSlugs(content));
    }
    return slugCache.get(filePath);
  }

  let checkedLinks = 0;

  for (const filePath of files) {
    const content = fs.readFileSync(filePath, 'utf8');
    const links = extractMarkdownLinks(content);
    const sourceRel = relPath(rootDir, filePath);

    for (const { target, line } of links) {
      // Skip external URLs and schemes (http:, https:, mailto:, etc.)
      if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(target)) {
        continue;
      }

      checkedLinks += 1;
      const hashIdx = target.indexOf('#');
      const rawFilePart = hashIdx === -1 ? target : target.slice(0, hashIdx);
      const rawAnchorPart = hashIdx === -1 ? '' : target.slice(hashIdx + 1);
      const filePartNoQuery = rawFilePart.split('?')[0];

      let decodedFilePart = filePartNoQuery;
      try {
        decodedFilePart = decodeURIComponent(filePartNoQuery);
      } catch {
        // Keep raw value if percent-encoding is malformed
      }

      const targetPath = decodedFilePart
        ? path.resolve(path.dirname(filePath), decodedFilePart)
        : filePath;

      const relToRoot = path.relative(resolvedRoot, targetPath);
      if (relToRoot.startsWith('..') || path.isAbsolute(relToRoot)) {
        errors.push(
          `${sourceRel}:${line}: relative link ${JSON.stringify(target)} escapes repository root`,
        );
        continue;
      }

      if (!fs.existsSync(targetPath)) {
        errors.push(
          `${sourceRel}:${line}: broken relative link ${JSON.stringify(target)} (resolved to ${relPath(rootDir, targetPath)})`,
        );
        continue;
      }

      if (rawAnchorPart) {
        if (!fs.statSync(targetPath).isFile() || !targetPath.endsWith('.md')) {
          continue;
        }
        let decodedAnchor = rawAnchorPart;
        try {
          decodedAnchor = decodeURIComponent(rawAnchorPart);
        } catch {
          // Keep raw value
        }
        const slugs = getSlugsForFile(targetPath);
        if (!slugs.has(decodedAnchor.toLowerCase())) {
          errors.push(
            `${sourceRel}:${line}: broken heading anchor #${rawAnchorPart} in ${relPath(rootDir, targetPath)}`,
          );
        }
      }
    }
  }

  return { errors, checkedFiles: files.length, checkedLinks };
}

export function checkFacultyReadmeAndFormats(rootDir) {
  const errors = [];
  const facultyDir = path.join(rootDir, 'skills', 'faculty');
  const facultyReadmePath = path.join(facultyDir, 'README.md');

  if (!fs.existsSync(facultyReadmePath)) {
    errors.push('skills/faculty/README.md: file is missing');
  } else {
    const content = fs.readFileSync(facultyReadmePath, 'utf8');
    const links = extractMarkdownLinks(content);
    const linkedTargets = new Set();

    for (const { target } of links) {
      if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(target)) {
        continue;
      }
      const filePart = target.split('#')[0].split('?')[0];
      if (!filePart) {
        continue;
      }
      linkedTargets.add(path.resolve(facultyDir, filePart));
    }

    for (const role of EXPECTED_FACULTY_ROLES) {
      const roleDir = path.resolve(facultyDir, role);
      const roleSkillMd = path.resolve(roleDir, 'SKILL.md');
      if (!linkedTargets.has(roleSkillMd) && !linkedTargets.has(roleDir)) {
        errors.push(
          `skills/faculty/README.md: missing link to Faculty role ${JSON.stringify(role)} (${role}/SKILL.md)`,
        );
      }
    }
  }

  // Check every *-FORMAT.md referenced by any role exists
  const skillDirs = discoverFacultySkillDirs(rootDir);
  const formatRefRe = /(?:^|[^A-Za-z0-9_./-])(?:\.\/)?([A-Z0-9]+(?:-[A-Z0-9]+)*-FORMAT\.md)\b/g;

  for (const role of skillDirs) {
    const roleDir = path.join(facultyDir, role);
    const roleMdFiles = walkMarkdownFiles(roleDir);

    for (const mdPath of roleMdFiles) {
      const stripped = stripFencedCodeBlocks(fs.readFileSync(mdPath, 'utf8'));
      const lines = stripped.split('\n');
      const sourceRel = relPath(rootDir, mdPath);

      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        formatRefRe.lastIndex = 0;
        let match;
        while ((match = formatRefRe.exec(line)) !== null) {
          const formatFile = match[1];
          const expectedPath = path.join(roleDir, formatFile);
          if (!fs.existsSync(expectedPath)) {
            errors.push(
              `${sourceRel}:${i + 1}: referenced format file ${formatFile} does not exist at ${relPath(rootDir, expectedPath)}`,
            );
          }
        }
      }
    }
  }

  return { errors };
}

/**
 * Enforce no em dashes (U+2014) in maintained documentation.
 * Excludes:
 * - skills/faculty/docs/sources/** (quoted source notes and attribution companions)
 * - fenced code blocks
 * - skills/faculty/<role>/*.md (skill definitions and artifact format templates,
 *   which intentionally use em dashes in SBAR/Plus-Delta templates and routing literals)
 */
export function checkNoEmDashes(rootDir) {
  const errors = [];
  const docFiles = [];

  for (const docRel of ROOT_DOC_FILES) {
    const full = path.join(rootDir, docRel);
    if (fs.existsSync(full)) {
      docFiles.push(full);
    }
  }

  const facultyReadme = path.join(rootDir, 'skills', 'faculty', 'README.md');
  if (fs.existsSync(facultyReadme)) {
    docFiles.push(facultyReadme);
  }

  const docsDir = path.join(rootDir, 'skills', 'faculty', 'docs');
  const sourcesDir = path.resolve(docsDir, 'sources');
  for (const filePath of walkMarkdownFiles(docsDir)) {
    const resolved = path.resolve(filePath);
    if (resolved === sourcesDir || resolved.startsWith(`${sourcesDir}${path.sep}`)) {
      continue;
    }
    docFiles.push(filePath);
  }

  for (const filePath of docFiles) {
    const stripped = stripFencedCodeBlocks(fs.readFileSync(filePath, 'utf8'));
    const lines = stripped.split('\n');
    const sourceRel = relPath(rootDir, filePath);

    for (let i = 0; i < lines.length; i += 1) {
      if (lines[i].includes('\u2014')) {
        errors.push(
          `${sourceRel}:${i + 1}: em dash (—) found in maintained documentation: ${lines[i].trim()}`,
        );
      }
    }
  }

  return { errors, checkedDocFiles: docFiles.length };
}

export function runChecks(rootDir) {
  const fm = checkFrontmatter(rootDir);
  const mp = checkMarketplace(rootDir);
  const policy = checkInvocationPolicy(rootDir);
  const links = checkMarkdownLinks(rootDir);
  const readmeFormats = checkFacultyReadmeAndFormats(rootDir);
  const emDashes = checkNoEmDashes(rootDir);

  const errors = [
    ...fm.errors,
    ...mp.errors,
    ...policy.errors,
    ...links.errors,
    ...readmeFormats.errors,
    ...emDashes.errors,
  ];

  return {
    ok: errors.length === 0,
    errors,
    stats: {
      skills: fm.skillDirs.length,
      markdownFiles: links.checkedFiles,
      relativeLinks: links.checkedLinks,
      maintainedDocFiles: emDashes.checkedDocFiles,
    },
  };
}

function main() {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = process.argv[2]
    ? path.resolve(process.argv[2])
    : path.resolve(scriptDir, '..');

  const result = runChecks(repoRoot);
  if (!result.ok) {
    console.error(`Repository check failed with ${result.errors.length} error(s):\n`);
    for (const err of result.errors) {
      console.error(`- ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `Repository check passed: ${result.stats.skills} skills, ${result.stats.markdownFiles} markdown files, ${result.stats.relativeLinks} relative links, ${result.stats.maintainedDocFiles} maintained docs verified.`,
  );
}

function isMainModule() {
  if (!process.argv[1]) {
    return false;
  }
  const scriptRealPath = fs.realpathSync(fileURLToPath(import.meta.url));
  let entryRealPath;
  try {
    entryRealPath = fs.realpathSync(process.argv[1]);
  } catch {
    entryRealPath = path.resolve(process.argv[1]);
  }
  return pathToFileURL(scriptRealPath).href === pathToFileURL(entryRealPath).href;
}

if (isMainModule()) {
  main();
}
