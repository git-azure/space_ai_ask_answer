// @spec ACCEPT-06
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const EXPECTED_SPEC_IDS = [
  'ARCH-01', 'ARCH-02', 'ARCH-03', 'ARCH-04', 'ARCH-05', 'ARCH-06', 'ARCH-07',
  'FUNC-01', 'FUNC-02', 'FUNC-03', 'FUNC-04', 'FUNC-05',
  'SCHEMA-01', 'SCHEMA-02', 'SCHEMA-03', 'SCHEMA-04', 'SCHEMA-05', 'SCHEMA-06',
  'API-01', 'API-02', 'API-03', 'API-04', 'API-05', 'API-06',
  'STATE-01', 'STATE-02', 'STATE-03',
  'PROMPT-01', 'PROMPT-02', 'PROMPT-03', 'PROMPT-04',
  'FALLBACK-01', 'FALLBACK-02', 'FALLBACK-03', 'FALLBACK-04', 'FALLBACK-05',
  'SEC-01', 'SEC-02', 'SEC-03', 'SEC-04',
  'TELEMETRY-01', 'TELEMETRY-02',
  'CONFIG-01',
  'ACCEPT-01', 'ACCEPT-02', 'ACCEPT-03', 'ACCEPT-04', 'ACCEPT-05', 'ACCEPT-06'
];

async function collectFiles(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(full)));
    } else if (/\.(mjs|js|css|py)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

test('Bidirectional Traceability: Spec doc IDs, @spec code annotations, and mapped file paths stay 100% consistent', async () => {
  const specPath = path.join(ROOT_DIR, 'docs', 'space-ai-assistant-design-spec.md');
  const specText = await fs.readFile(specPath, 'utf8');

  // 1. Verify all expected Spec IDs are documented
  const docIds = new Set();
  const idMatches = specText.match(/\b(?:ARCH|FUNC|SCHEMA|API|STATE|PROMPT|FALLBACK|SEC|TELEMETRY|CONFIG|ACCEPT)-\d{2}\b/g) || [];
  for (const id of idMatches) docIds.add(id);

  for (const expectedId of EXPECTED_SPEC_IDS) {
    assert.ok(docIds.has(expectedId), `Design spec is missing Spec ID: ${expectedId}`);
  }

  // 2. Scan code/test files for @spec annotations
  const codeFiles = [
    path.join(ROOT_DIR, 'server.mjs'),
    ...(await collectFiles(path.join(ROOT_DIR, 'src'))),
    ...(await collectFiles(path.join(ROOT_DIR, 'demo'))),
    ...(await collectFiles(path.join(ROOT_DIR, 'tests')))
  ];

  const codeIds = new Set();
  for (const file of codeFiles) {
    const content = await fs.readFile(file, 'utf8');
    const lines = content.split(/\r?\n/);
    for (const line of lines) {
      const m = line.match(/@spec\s+(.+?)(?:\*\/|$)/);
      if (m) {
        const ids = m[1].match(/\b(?:ARCH|FUNC|SCHEMA|API|STATE|PROMPT|FALLBACK|SEC|TELEMETRY|CONFIG|ACCEPT)-\d{2}\b/g) || [];
        for (const id of ids) {
          codeIds.add(id);
          assert.ok(docIds.has(id), `Code file ${path.relative(ROOT_DIR, file)} references undocumented @spec ID: ${id}`);
        }
      }
    }
  }

  // 3. Every expected Spec ID must be implemented/referenced in code or tests
  for (const expectedId of EXPECTED_SPEC_IDS) {
    assert.ok(codeIds.has(expectedId), `Spec ID ${expectedId} has no @spec annotation in src/ or tests/`);
  }

  // 4. Verify all file paths referenced in Section 10 traceability table exist on disk
  const sec10Index = specText.indexOf('## 第 10 章');
  assert.ok(sec10Index !== -1, 'Missing Section 10 bidirectional traceability table');
  const sec10Text = specText.slice(sec10Index);
  const pathMatches = sec10Text.match(/`((?:src|demo|tests|docs)\/[^`\s]+|server\.mjs)`/g) || [];
  assert.ok(pathMatches.length > 20, 'Expected mapped file paths in Section 10');

  for (const rawMatch of pathMatches) {
    const relPath = rawMatch.slice(1, -1);
    const absPath = path.join(ROOT_DIR, relPath);
    const exists = await fs.stat(absPath).then(() => true).catch(() => false);
    assert.equal(exists, true, `Mapped file path in Section 10 does not exist: ${relPath}`);
  }
});
