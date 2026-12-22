import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  EXPECTED_FACULTY_ROLES,
  MANUAL_ROLES,
  checkFacultyReadmeAndFormats,
  checkFrontmatter,
  checkInvocationPolicy,
  checkMarkdownLinks,
  checkMarketplace,
  checkNoEmDashes,
  runChecks,
} from './check.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');

function writeFile(rootDir, relPath, contents) {
  const fullPath = path.join(rootDir, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, contents, 'utf8');
}

function createValidFixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'faculty-check-fixture-'));
  t.after(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  writeFile(dir, 'README.md', '# Faculty\n\nSee [Faculty](skills/faculty/README.md).\n');
  writeFile(dir, 'AGENTS.md', '# lonlydwolf/faculty\n\nSee [Contributing](CONTRIBUTING.md).\n');
  writeFile(dir, 'CONTRIBUTING.md', '# Contributing\n\n## Report a problem\n\nDetails.\n');
  writeFile(
    dir,
    '.claude-plugin/README.md',
    '# Skill catalog\n\nSee [marketplace.json](marketplace.json).\n',
  );
  writeFile(
    dir,
    '.claude-plugin/marketplace.json',
    JSON.stringify(
      {
        name: 'lonlydwolf-faculty',
        description: 'Faculty fixture.',
        owner: { name: 'lonlydwolf', url: 'https://github.com/lonlydwolf' },
        plugins: [
          {
            name: 'faculty',
            description: 'Faculty roles.',
            source: './skills/faculty',
            skills: EXPECTED_FACULTY_ROLES.map((r) => `./${r}`),
          },
        ],
      },
      null,
      2,
    ),
  );

  const roleLinks = EXPECTED_FACULTY_ROLES.map((r) => `- [\`${r}\`](${r}/SKILL.md)`).join('\n');
  writeFile(
    dir,
    'skills/faculty/README.md',
    `# Faculty\n\n${roleLinks}\n\nSee [Install](docs/INSTALL.md#install).\n`,
  );
  writeFile(
    dir,
    'skills/faculty/docs/INSTALL.md',
    '# Install Faculty\n\n## Install\n\nRun `npx skills@latest add lonlydwolf/faculty`.\n',
  );
  writeFile(
    dir,
    'skills/faculty/docs/sources/example.md',
    '# Source note\n\nQuoted source text — em dashes allowed in quoted source notes.\n',
  );

  for (const role of EXPECTED_FACULTY_ROLES) {
    const isManual = MANUAL_ROLES.includes(role);
    const fmLines = [
      '---',
      `name: ${role}`,
      `description: Fixture description for ${role}.`,
      ...(isManual ? ['disable-model-invocation: true'] : []),
      '---',
      '',
      `# ${role}`,
      '',
    ];
    if (role === 'tutor') {
      fmLines.push('Use [EVAL-FORMAT.md](./EVAL-FORMAT.md#assessment) for reports.');
      writeFile(dir, 'skills/faculty/tutor/EVAL-FORMAT.md', '# Eval format\n\n## Assessment\n\nOK.\n');
    }
    writeFile(dir, `skills/faculty/${role}/SKILL.md`, `${fmLines.join('\n')}\n`);

    if (isManual) {
      writeFile(
        dir,
        `skills/faculty/${role}/agents/openai.yaml`,
        'policy:\n  allow_implicit_invocation: false\n',
      );
    }
  }

  return dir;
}

describe('repository validator', () => {
  it('passes on the real repository', () => {
    const result = runChecks(REPO_ROOT);
    assert.equal(result.ok, true, `Expected real repo to pass, got:\n${result.errors.join('\n')}`);
    assert.equal(result.stats.skills, 7);
  });

  it('passes on a minimal valid fixture', (t) => {
    const dir = createValidFixture(t);
    const result = runChecks(dir);
    assert.equal(result.ok, true, `Expected fixture to pass, got:\n${result.errors.join('\n')}`);
  });

  it('fails on malformed YAML frontmatter and duplicate keys', (t) => {
    const dir = createValidFixture(t);
    writeFile(
      dir,
      'skills/faculty/teacher/SKILL.md',
      '---\nname: teacher\nname: teacher\ndescription: Duplicate key.\ndisable-model-invocation: true\n---\n\n# Teacher\n',
    );
    const fm = checkFrontmatter(dir);
    assert.ok(fm.errors.some((e) => e.includes('Invalid YAML frontmatter')));

    writeFile(
      dir,
      'skills/faculty/editor/SKILL.md',
      '---\nname: editor\ndescription: [unclosed\ndisable-model-invocation: true\n---\n\n# Editor\n',
    );
    const fm2 = checkFrontmatter(dir);
    assert.ok(fm2.errors.some((e) => e.includes('skills/faculty/editor/SKILL.md')));
  });

  it('fails on missing description, folder mismatch, and duplicate names', (t) => {
    const dir = createValidFixture(t);
    writeFile(
      dir,
      'skills/faculty/roommate/SKILL.md',
      '---\nname: teacher\ndescription: ""\ndisable-model-invocation: true\n---\n\n# Roommate\n',
    );
    const fm = checkFrontmatter(dir);
    assert.ok(fm.errors.some((e) => e.includes('does not match folder name')));
    assert.ok(fm.errors.some((e) => e.includes('duplicate skill name')));
    assert.ok(fm.errors.some((e) => e.includes("'description' must be a non-empty string")));
  });

  it('fails on invocation policy parity mismatches', (t) => {
    const dir = createValidFixture(t);

    // Drop openai.yaml from a manual role
    fs.rmSync(path.join(dir, 'skills/faculty/teacher/agents/openai.yaml'));
    // Flip allow_implicit_invocation on another manual role
    writeFile(
      dir,
      'skills/faculty/editor/agents/openai.yaml',
      'policy:\n  allow_implicit_invocation: true\n',
    );
    // Drop disable-model-invocation from a manual role
    writeFile(
      dir,
      'skills/faculty/tutor/SKILL.md',
      '---\nname: tutor\ndescription: Tutor without manual flag.\n---\n\n# Tutor\n',
    );
    // Make librarian manual-only (forbidden)
    writeFile(
      dir,
      'skills/faculty/librarian/SKILL.md',
      '---\nname: librarian\ndescription: Research.\ndisable-model-invocation: true\n---\n\n# Librarian\n',
    );
    writeFile(
      dir,
      'skills/faculty/librarian/agents/openai.yaml',
      'policy:\n  allow_implicit_invocation: false\n',
    );

    const policy = checkInvocationPolicy(dir);
    assert.ok(
      policy.errors.some((e) => e.includes('teacher/agents/openai.yaml: missing required')),
    );
    assert.ok(
      policy.errors.some((e) => e.includes('editor/agents/openai.yaml: must set')),
    );
    assert.ok(
      policy.errors.some((e) => e.includes("tutor/SKILL.md: manual role must set 'disable-model-invocation: true'")),
    );
    assert.ok(
      policy.errors.some((e) => e.includes("librarian/SKILL.md: model-invocable role must not set")),
    );
    assert.ok(
      policy.errors.some((e) => e.includes("librarian/agents/openai.yaml: model-invocable role must not set")),
    );
  });

  it('fails on broken relative links and broken heading anchors while ignoring code blocks and preserving snake_case anchors', (t) => {
    const dir = createValidFixture(t);
    writeFile(
      dir,
      'skills/faculty/docs/INSTALL.md',
      '# Install Faculty\n\n## Install\n\n## allow_implicit_invocation_check\n\nDetails.\n',
    );
    writeFile(
      dir,
      'README.md',
      [
        '# Faculty',
        '',
        'Good link: [Install](skills/faculty/docs/INSTALL.md#install).',
        'Snake case anchor: [Policy](skills/faculty/docs/INSTALL.md#allow_implicit_invocation_check).',
        'Broken file: [Missing](skills/faculty/docs/NO-SUCH-FILE.md).',
        'Broken anchor: [Bad anchor](skills/faculty/docs/INSTALL.md#does-not-exist).',
        'Inline code ignored: `[fake](missing.md)`',
        '',
        '```md',
        '[also-ignored](missing-in-fence.md#nope)',
        '```',
        '',
      ].join('\n'),
    );

    const links = checkMarkdownLinks(dir);
    assert.equal(links.errors.length, 2, `Expected 2 link errors, got:\n${links.errors.join('\n')}`);
    assert.ok(links.errors.some((e) => e.includes('NO-SUCH-FILE.md')));
    assert.ok(links.errors.some((e) => e.includes('#does-not-exist')));
  });

  it('requires exact backtick run lengths for code spans and avoids heading slug collisions', (t) => {
    const dir = createValidFixture(t);
    writeFile(
      dir,
      'skills/faculty/docs/TEST-SLUGS.md',
      [
        '# A',
        '',
        '## A-1',
        '',
        '## A',
        '',
        'Valid link to third heading: [third](#a-2).',
        'Unmatched single backtick before double backticks: ` [broken](MISSING.md) ``',
      ].join('\n'),
    );

    const links = checkMarkdownLinks(dir);
    assert.equal(links.errors.length, 1, `Expected 1 link error, got:\n${links.errors.join('\n')}`);
    assert.ok(links.errors[0].includes('MISSING.md'));
  });

  it('fails on unlisted skill directory, dangling marketplace entry, and parent skills/faculty/SKILL.md', (t) => {
    const dir = createValidFixture(t);
    writeFile(
      dir,
      'skills/faculty/SKILL.md',
      '---\nname: faculty\ndescription: Parent skill should be forbidden.\n---\n',
    );
    writeFile(
      dir,
      'skills/faculty/unlisted-role/SKILL.md',
      '---\nname: unlisted-role\ndescription: Not in marketplace.\n---\n',
    );

    const mpPath = path.join(dir, '.claude-plugin/marketplace.json');
    const mp = JSON.parse(fs.readFileSync(mpPath, 'utf8'));
    mp.plugins[0].skills.push('./ghost-role');
    fs.writeFileSync(mpPath, JSON.stringify(mp, null, 2));

    const result = checkMarketplace(dir);
    assert.ok(result.errors.some((e) => e.includes('parent collection SKILL.md is forbidden')));
    assert.ok(result.errors.some((e) => e.includes('unlisted-role: skill directory is not listed')));
    assert.ok(result.errors.some((e) => e.includes('./ghost-role')));
  });

  it('fails on missing role link in skills/faculty/README.md and missing referenced *-FORMAT.md', (t) => {
    const dir = createValidFixture(t);
    writeFile(
      dir,
      'skills/faculty/README.md',
      '# Faculty\n\nOnly links [teacher](teacher/SKILL.md).\n',
    );
    writeFile(
      dir,
      'skills/faculty/editor/SKILL.md',
      '---\nname: editor\ndescription: Editor.\ndisable-model-invocation: true\n---\n\nRead `MISSING-FORMAT.md` and `./ALSO-MISSING-FORMAT.md` before reviewing.\n',
    );

    const result = checkFacultyReadmeAndFormats(dir);
    assert.ok(result.errors.some((e) => e.includes('missing link to Faculty role "init-course"')));
    assert.ok(result.errors.some((e) => e.includes('MISSING-FORMAT.md does not exist')));
    assert.ok(result.errors.some((e) => e.includes('ALSO-MISSING-FORMAT.md does not exist')));
  });

  it('fails on em dashes in maintained docs while allowing fenced code blocks and docs/sources/**', (t) => {
    const dir = createValidFixture(t);
    writeFile(
      dir,
      'CONTRIBUTING.md',
      [
        '# Contributing',
        '',
        '```text',
        'Code block — allowed',
        '```',
        '',
        'Maintained prose — not allowed.',
        '',
      ].join('\n'),
    );

    const result = checkNoEmDashes(dir);
    assert.equal(result.errors.length, 1, `Expected 1 em-dash error, got:\n${result.errors.join('\n')}`);
    assert.ok(result.errors[0].includes('CONTRIBUTING.md:7'));
  });
});
