import { assert, describe, it } from '@effect/vitest';
import { capturesOf } from '@microeinhundert/test-kit/features/views/lib/html-captures.ts';
import { Array, Effect, pipe, String } from 'effect';

import type { Generation } from '#src/features/generations/model/generation.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { decodeRef, viewUrl } from '#tests/helpers/addresses.ts';
import { html } from '#tests/helpers/response-bodies.ts';
import { redirectOf } from '#tests/helpers/response-redirects.ts';
import { storedGenerationEncoded, storeGeneration } from '#tests/helpers/stored-records.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';

import tile from '#src/features/results/ui/image-tile/image-tile.module.css';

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
const recordOf = ({ created, id, status = 'Pending' }: SavedGeneration): typeof Generation.Encoded => {
  return {
    created: `${created}T00:00:00.000Z`,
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
  return storeGeneration(fixture, recordOf(generation));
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

describe('Server-owned library state', () => {
  it.effect('does not mutate persisted entries when rendering their order', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const generation = {
        created: '2026-11-15',
        id: 'job-1',
      };

      yield* save(fixture, generation);

      yield* html(fixture);

      const stored = yield* storedGenerationEncoded(fixture, {
        draftId: 'draft',
        requestId: 'job-1',
      });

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
        StudioRoute.print(
          StudioRoute.Library({
            search: {
              cursor: nextCursor,
            },
          }),
        ),
      );

      assert.match(page, /5 images/u);
    });
  });

  it.effect.each([
    {
      cursor: '',
      label: 'an empty',
    },
    {
      cursor: pipe('x', String.repeat(4097)),
      label: 'an oversized',
    },
  ])('redirects $label cursor temporarily to the library without it', ({ cursor }) => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get(`/library?cursor=${cursor}`);

      assert.deepStrictEqual(redirectOf(response), {
        location: '/library',
        status: 307,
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
      assert.deepStrictEqual(capturesOf(page, new RegExp(`<a\\b(?=[^>]*\\bclass="(?:[^"]*\\s)?${tile.tile}(?:\\s[^"]*)?")(?=[^>]*\\bhref="([^"]+)")[^>]*>`, 'gu')), [viewUrl(second.ref)]);
    });
  });
});
