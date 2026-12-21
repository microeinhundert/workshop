import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { test } from 'vite-plus/test';

import { execute } from '../src/store.mjs';
test('private profiles, revisions, credit ceilings and deletion', async () => {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync('drizzle/0000_profiles.sql', 'utf8'));
  const db = {
    prepare: (q) => ({
      bind: (...args) => {
        const s = sql.prepare(q);
        return { first: () => s.get(...args), all: () => ({ results: s.all(...args) }), run: () => ({ meta: s.run(...args) }) };
      },
    }),
  };
  const call = (name, args = {}, user = 'a') => execute(db, user, 'dayroll_' + name, { id: 'me', ...args });
  const profile = { name: 'Lee', credits: 5, hair: 'waves', style: 'denim', appearance: 'freckles', references: [], sizes: '', shoots: [], wardrobe: [] };
  const input = { revision: 'new', consent: true, profile };
  assert.ok((await call('save', { ...input, consent: false })).error);
  assert.ok((await call('save', { ...input, profile: {} })).error);
  assert.ok((await call('read', { id: '?' })).error);
  const first = await call('save', input);
  assert.ok(first.revision);
  assert.ok((await call('save', input)).error);
  assert.equal((await call('profiles')).length, 1);
  assert.ok((await call('read', {}, 'b')).error);
  assert.deepEqual((await call('read')).profile, profile);
  const { revision } = await call('save', { ...input, revision: first.revision });
  const quote = { count: 2, unitCost: 2, spent: 1, balance: 4, round: 0 };
  assert.equal((await call('quote', quote)).withinLimit, true);
  for (const patch of [{ balance: 3 }, { spent: 2 }]) assert.equal((await call('quote', { ...quote, ...patch })).withinLimit, false);
  for (const patch of [{ round: 3 }, { spent: -1 }, { unitCost: 0 }, { count: 5 }]) assert.ok((await call('quote', { ...quote, ...patch })).error);
  assert.ok((await call('delete', { revision })).error);
  assert.ok((await call('delete', { revision: first.revision, confirm: true })).error);
  assert.ok((await call('delete', { revision, confirm: true })).deleted);
  assert.deepEqual(await call('profiles'), []);
});
