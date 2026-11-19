import { describe, it } from '@effect/vitest';
import { Array, Effect, String } from 'effect';
import { expect } from 'vite-plus/test';

import { decodeRef, viewUrl } from '#tests/helpers/addresses.ts';
import { storedEncoded, storeJson } from '#tests/helpers/bucket.ts';
import { errorAnswer, html } from '#tests/helpers/response-bodies.ts';
import { jobRecord } from '#tests/helpers/storage-keys.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';
import type { Generation } from '@/features/generations/model/generation';

import actions from '@/features/generations/ui/generation-card-actions.module.css';

/**
 * Generation record of the shared test draft; it is pending unless a status is given.
 */
interface SavedGeneration {
  readonly created: string;
  readonly id: string;
  readonly status?: Generation['status'];
}

/**
 * The persisted record of a generation of the shared test draft.
 */
const recordOf = ({ created, id, status = 'Pending' }: SavedGeneration) => {
  return { created, draft_id: 'draft', request_id: id, resolution: '2k', status };
};

/**
 * Stores a generation record of the shared test draft.
 */
const save = (fixture: Studio, generation: SavedGeneration) => {
  return storeJson(fixture.bucket, jobRecord({ draft_id: 'draft', request_id: generation.id }), recordOf(generation));
};

/**
 * Stores many generations created on the same day.
 */
const saveMany = (fixture: Studio, count: number) => {
  return Effect.forEach(
    Array.range(0, count - 1),
    (index) => {
      return save(fixture, { created: '2026-11-18', id: `job-${index}` });
    },
    { concurrency: 1, discard: true },
  );
};

/**
 * Every capture of a pattern's first group in a page.
 */
const capturesOf = (page: string, pattern: RegExp) => {
  return Array.map(Array.fromIterable(String.matchAll(pattern)(page)), (match) => {
    return match[1];
  });
};

describe('Server-owned Remix library state', () => {
  it.effect('does not mutate persisted entries when rendering their order', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const generation = { created: '2026-11-15', id: 'job-1' };
      yield* save(fixture, generation);
      yield* html(fixture);
      const stored = yield* storedEncoded(fixture.bucket, jobRecord({ draft_id: 'draft', request_id: 'job-1' }));
      expect(stored).toStrictEqual(recordOf(generation));
    });
  });

  it.effect('renders the next saved page through its cursor URL', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* saveMany(fixture, 55);
      const { next_cursor: cursor } = yield* fixture.tool('compose_generations');
      const nextCursor = yield* Effect.fromOption(cursor);
      const page = yield* html(fixture, `/generations?cursor=${encodeURIComponent(nextCursor)}`);
      expect(page).toMatch(/5 generations shown/u);
    });
  });

  it.effect.each([
    ['an empty', ''],
    ['an oversized', String.repeat(4097)('x')],
  ] as const)('answers %s cursor with a 400 and its JSON error body', ([, cursor]) => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const answer = yield* Effect.flatMap(fixture.get(`/generations?cursor=${cursor}`), errorAnswer);
      expect(answer).toStrictEqual({ body: { error: 'Invalid generations cursor' }, status: 400 });
    });
  });

  it.effect('deletes only the selected draft and request pair from the rendered library', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const first = yield* fixture.completed;
      const second = yield* fixture.completed;
      const address = yield* decodeRef(first.ref);
      const client = yield* fixture.rpc();
      yield* client.DeleteGeneration(address);
      const page = yield* html(fixture);
      expect(capturesOf(page, new RegExp(`<a\\b(?=[^>]*\\bclass="${actions.view}")(?=[^>]*\\bhref="([^"]+)")[^>]*>`, 'gu'))).toStrictEqual([viewUrl(second.ref)]);
    });
  });
});
