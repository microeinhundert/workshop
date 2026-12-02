import { assert, describe, it } from '@effect/vitest';
import { assertNone } from '@effect/vitest/utils';
import { firstOf } from '@microeinhundert/test-kit/shared/lib/first-of.ts';
import { forgetCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Effect, pipe, String, Struct } from 'effect';

import { decodeRef, viewUrl } from '#tests/helpers/addresses.ts';
import { completedGeneration } from '#tests/helpers/completed-generation.ts';
import { CAPTION } from '#tests/helpers/draft-inputs.ts';
import { storeGeneration } from '#tests/helpers/stored-records.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';
import type { ToolSuccess } from '#tests/helpers/tool-success.ts';

/**
 * Number of jobs the pagination test stores, more than one listing page holds.
 */
const PAGINATED_JOBS = 55;

/**
 * One entry of a listing page.
 */
type ListingEntry = ToolSuccess<'compose_generations'>['generations'][number];

/**
 * Draft ID of a listing entry.
 */
const draftIdOf = (item: ListingEntry) => {
  return item.draftId;
};

/**
 * Distinct draft IDs of listing entries, sorted.
 */
const distinctDraftIds = (items: readonly ListingEntry[]) => {
  return pipe(items, Array.map(draftIdOf), Array.dedupe, Array.sort(String.Order));
};

/**
 * Stores a pending job record for one numbered draft.
 */
const storePendingJob = (fixture: Studio, index: number) => {
  const draftId = `draft-${index}`;

  return storeGeneration(fixture, {
    created: '2026-01-01T00:00:00.000Z',
    draftId,
    requestId: 'request',
    resolution: '2k',
    status: 'Pending',
  });
};

describe('Generation listing', () => {
  it.effect('lists generations from multiple drafts', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const first = yield* fixture.completed;
      const second = yield* fixture.completed;

      const page = yield* fixture.tool('compose_generations');

      assert.deepStrictEqual<readonly string[]>(distinctDraftIds(page.generations), Array.sort([first.ref.draftId, second.ref.draftId], String.Order));
    });
  });

  it.effect('answers the last page without a next cursor', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* completedGeneration;

      const page = yield* fixture.tool('compose_generations');

      assertNone(page.nextCursor);
    });
  });

  it.effect('paginates beyond the draft-list limit', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* Effect.forEach(
        Array.range(0, PAGINATED_JOBS - 1),
        (index) => {
          return storePendingJob(fixture, index);
        },
        {
          concurrency: 1,
          discard: true,
        },
      );

      const first = yield* fixture.tool('compose_generations');
      const cursor = yield* Effect.fromOption(first.nextCursor);

      const second = yield* fixture.tool('compose_generations', {
        cursor,
      });

      assert.lengthOf(distinctDraftIds(Array.appendAll(first.generations, second.generations)), PAGINATED_JOBS);
    });
  });

  it.effect('isolates listing entries by signed-in owner', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* completedGeneration;

      const page = yield* fixture.tool('compose_generations', {}, 'bob');

      assert.deepStrictEqual(page.generations, []);
    });
  });

  it.effect('links ready generations to their detail pages', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completedGeneration;

      const page = yield* fixture.tool('compose_generations');

      const card = yield* firstOf(page.generations);
      assert.strictEqual(card.viewUrl, viewUrl(ref));
    });
  });

  it.effect('shows each card’s prompt under the input its generation was made from', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completedGeneration;
      const source = yield* decodeRef(ref);

      const page = yield* fixture.tool('compose_generations');

      assert.deepStrictEqual(Array.map(page.generations, Struct.pick(['draftId', 'input', 'requestId'])), [
        {
          ...source,
          input: {
            prompt: CAPTION,
          },
        },
      ]);
    });
  });

  it.effect('does not expose a preview link for unfinished jobs', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.submitted;

      const page = yield* fixture.tool('compose_generations');

      const card = yield* firstOf(page.generations);
      assert.isUndefined(card.imageUrl);
    });
  });

  it.effect('does not contact BFL while listing saved generations', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* completedGeneration;
      forgetCalls(fixture.fetch);

      yield* fixture.tool('compose_generations');

      assert.lengthOf(fixture.requests(''), 0);
    });
  });
});
