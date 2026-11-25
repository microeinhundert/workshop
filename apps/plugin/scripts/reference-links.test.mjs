import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { validateReferenceGraph } from './reference-links.mjs';

async function fixture(t, documents) {
  const root = await mkdtemp(join(tmpdir(), 'studio-reference-links-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const [name, source] of Object.entries(documents)) {
    await mkdir(join(root, name, '..'), { recursive: true });
    await writeFile(join(root, name), source);
  }
  return root;
}

test('follows cross-file sections, back-links and repeated heading anchors', async (t) => {
  const root = await fixture(t, {
    'SKILL.md': '# Router\n[work](references/work.md#saved-work-1)\n[external](https://example.com/absent#none)',
    'references/work.md': '# Saved work\n## Saved work\n[back](../SKILL.md#router)',
  });
  assert.deepEqual(await validateReferenceGraph(root), []);
});

test('reports missing target and renamed section instead of silently losing rules', async (t) => {
  const root = await fixture(t, {
    'SKILL.md': '# Router\n[work](work.md#old-name)\n[missing](missing.md)',
    'work.md': '# Current name',
  });
  assert.deepEqual(await validateReferenceGraph(root), [
    'SKILL.md -> work.md#old-name: missing section',
    'SKILL.md -> missing.md: missing document',
  ]);
});

test('ignores example links/headings inside code and detects orphaned guides', async (t) => {
  const root = await fixture(t, {
    'SKILL.md': '# Router\n```md\n[example](missing.md)\n# Not a section\n```\n[bad](#not-a-section)',
    'orphan.md': '# Unrouted rules',
  });
  assert.deepEqual(await validateReferenceGraph(root), [
    'SKILL.md -> #not-a-section: missing section',
    'orphan.md: unreachable from SKILL.md',
  ]);
});

test('rejects dependencies outside the distributable skill', async (t) => {
  const root = await fixture(t, { 'SKILL.md': '# Router\n[private](../private.md)' });
  assert.deepEqual(await validateReferenceGraph(root), ['SKILL.md -> ../private.md: outside skill']);
});
