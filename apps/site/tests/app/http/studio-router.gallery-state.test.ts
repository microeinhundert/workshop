import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, String } from 'effect';

import type { Generation } from '#src/features/generations/model/generation.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';
import { decodeRef, viewUrl } from '#tests/helpers/addresses.ts';
import { storedEncoded, storeJson } from '#tests/helpers/bucket.ts';
import { errorAnswer, html } from '#tests/helpers/response-bodies.ts';
import { jobRecord } from '#tests/helpers/storage-keys.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';

import actions from '#src/features/generations/ui/generation-card-actions/generation-card-actions.module.css';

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
  return {
    created,
    draftId: 'draft',
    requestId: id,
    resolution: '2k',
    status,
  };
};

/**
 * Stores a generation record of the shared test draft.
 */
const save = (fixture: Studio, generation: SavedGeneration) => {
  return storeJson(
    fixture.bucket,
    jobRecord({
      draftId: 'draft',
      requestId: generation.id,
    }),
    recordOf(generation),
  );
};

/**
 * Stores many generations created on the same day.
 */
const saveMany = (fixture: Studio, count: number) => {
  return Effect.forEach(
    Array.range(0, count - 1),
    (index) => {
      return save(fixture, {
        created: '2026-11-18',
        id: `job-${index}`,
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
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

      const generation = {
        created: '2026-11-15',
        id: 'job-1',
      };

      yield* save(fixture, generation);

      yield* html(fixture);

      const stored = yield* storedEncoded(
        fixture.bucket,
        jobRecord({
          draftId: 'draft',
          requestId: 'job-1',
        }),
      );

      assert.deepStrictEqual(stored, recordOf(generation));
    });
  });

  it.effect('renders the next saved page through its cursor URL', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* saveMany(fixture, 55);
      const { nextCursor: cursor } = yield* fixture.tool('compose_generations');
      const nextCursor = yield* Effect.fromOption(cursor);

      const page = yield* html(
        fixture,
        studioRoutes.pages.generations.href(null, {
          searchParams: {
            cursor: nextCursor,
          },
        }),
      );

      assert.match(page, /5 generations shown/u);
    });
  });

  it.effect.each([
    {
      cursor: '',
      label: 'an empty',
    },
    {
      cursor: String.repeat(4097)('x'),
      label: 'an oversized',
    },
  ])('answers $label cursor with a 400 and its JSON error body', ({ cursor }) => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get(`/generations?cursor=${cursor}`);

      const answer = yield* errorAnswer(response);
      assert.deepStrictEqual(answer, {
        body: {
          error: 'Invalid generations cursor',
        },
        status: 400,
      });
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
      assert.deepStrictEqual(capturesOf(page, new RegExp(`<a\\b(?=[^>]*\\bclass="${actions.view}")(?=[^>]*\\bhref="([^"]+)")[^>]*>`, 'gu')), [viewUrl(second.ref)]);
    });
  });
});
