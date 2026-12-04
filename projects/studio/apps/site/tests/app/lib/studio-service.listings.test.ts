import { assert, describe, layer } from '@effect/vitest';
import { assertNone } from '@effect/vitest/utils';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { Array, DateTime, Duration, Effect, Match, Order, Predicate, Struct } from 'effect';
import { TestClock } from 'effect/testing';

import type { Studio } from '#src/app/lib/studio-service.ts';
import type { UserPorts } from '#src/app/lib/user-data.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { applicationLayer, applicationLayerOf } from '#tests/helpers/application-fixture.ts';
import { completed, memberRef, prepared, startedGroup } from '#tests/helpers/application-scenarios.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';

/**
 * When the favorites of these tests are marked: the test clock's start.
 */
const FAVORITED = DateTime.makeUnsafe(0);

/**
 * How many cards a listing answers per page.
 */
const PAGE_SIZE = 50;

/**
 * The smallest image the Studio accepts as a reference (256 px a side): a page of the listings takes fifty-one
 * submissions, each of which encodes its references, and the size of the images plays no part in the pagination.
 */
const SMALLEST_IMAGE = png({
  height: 256,
  width: 256,
});

/**
 * Something a listing card names: its draft and request.
 */
interface Keyed {
  readonly draftId: string;
  readonly requestId: string;
}

/**
 * The key of a card or reference, as `draft/request`.
 */
const keyOf = (keyed: Keyed) => {
  return `${keyed.draftId}/${keyed.requestId}`;
};

/**
 * The keys of a page's cards, in the order the page lists them.
 */
const keysOf = (page: { readonly generations: readonly Keyed[] }) => {
  return Array.map(page.generations, keyOf);
};

/**
 * The keys of the given cards or references in descending key order, as a listing orders cards created at one instant.
 */
const descendingKeys = (keyed: readonly Keyed[]) => {
  return Array.sort(Array.map(keyed, keyOf), Order.flip(Order.String));
};

/**
 * Runs the given number of requests in a fresh draft, each under its own request id built from its index.
 */
const requestsInOneDraft = Effect.fn('requestsInOneDraft')(function* (count: number, request: (app: Studio, ref: GenerationRef) => Effect.Effect<unknown, StudioFailure, UserPorts>) {
  const { app, draft } = yield* prepared;

  yield* Effect.forEach(
    Array.range(1, count),
    (index) => {
      return request(app, generationRef(draft.id, `request-${index}`));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return app;
});

/**
 * Reads a listing's first page and the page after its cursor.
 */
const twoPages = Effect.fn('twoPages')(function* (list: Studio['listImages']) {
  const first = yield* list({});

  const second = yield* list({
    cursor: yield* Effect.fromOption(first.nextCursor),
  });

  return {
    first,
    second,
  };
});

describe(
  'Studio service listings',
  {
    timeout: IMAGE_WORK_TIMEOUT,
  },
  () => {
    layer(applicationLayer, {
      buildPerTest: true,
    })('Image and group listings', (it) => {
      it.effect('lists every image newest first, group members included and group records left out', () => {
        return Effect.gen(function* () {
          const oldest = yield* completed;
          yield* TestClock.adjust(Duration.minutes(1));
          const { group, ref } = yield* startedGroup(2);
          yield* TestClock.adjust(Duration.minutes(1));
          const newest = yield* completed;

          const images = yield* oldest.app.listImages({});

          assert.deepStrictEqual(keysOf(images), [keyOf(newest.ref), ...descendingKeys(group.items), keyOf(oldest.ref)]);
          assert.notInclude(keysOf(images), keyOf(ref));
          assert.deepStrictEqual(Array.dedupe(Array.map(images.generations, Struct.get('kind'))), ['single']);
          assertNone(images.nextCursor);
        });
      });

      it.effect('leaves deleted generations and the members of deleted groups out of the images', () => {
        return Effect.gen(function* () {
          const kept = yield* completed;
          const deleted = yield* completed;
          const { ref } = yield* startedGroup(2);

          yield* kept.app.deleteGeneration(deleted.ref);
          yield* kept.app.deleteGroup(ref);

          const images = yield* kept.app.listImages({});
          const groups = yield* kept.app.listGroups({});
          assert.deepStrictEqual(keysOf(images), [keyOf(kept.ref)]);
          assert.lengthOf(groups.generations, 0);
        });
      });

      it.effect('shows the favorite state of each image, group members included', () => {
        return Effect.gen(function* () {
          const { app, group } = yield* startedGroup(2);
          const member = yield* memberRef(group, 1);

          yield* app.favorite(member);

          const images = yield* app.listImages({});

          const favorited = Array.flatMap(images.generations, (card) => {
            if (card.kind !== 'single' || Predicate.isUndefined(card.favoritedAt)) {
              return [];
            }

            return [[keyOf(card), card.favoritedAt]];
          });

          assert.deepStrictEqual(favorited, [[keyOf(member), FAVORITED]]);
          assert.lengthOf(images.generations, 2);
        });
      });

      it.effect('lists only the groups, newest first, each with the projection of its members', () => {
        return Effect.gen(function* () {
          const standalone = yield* completed;
          const older = yield* startedGroup(1);
          yield* TestClock.adjust(Duration.minutes(1));
          const newer = yield* startedGroup(2);

          const groups = yield* standalone.app.listGroups({});

          const listed = Array.map(groups.generations, (card) => {
            return Match.value(card).pipe(
              Match.discriminatorsExhaustive('kind')({
                group: (group) => {
                  return [keyOf(group), group.count];
                },
                single: (single) => {
                  return [keyOf(single), single.kind];
                },
              }),
            );
          });

          assert.deepStrictEqual(listed, [
            [keyOf(newer.ref), 2],
            [keyOf(older.ref), 1],
          ]);
          assertNone(groups.nextCursor);
        });
      });
    });

    layer(applicationLayerOf(SMALLEST_IMAGE), {
      buildPerTest: true,
    })('Listing pages', (it) => {
      it.effect('continues the images after their cursor, one page of fifty at a time', () => {
        return Effect.gen(function* () {
          const app = yield* requestsInOneDraft(PAGE_SIZE + 1, (studio, ref) => {
            return studio.submitGroup({
              ...ref,
              count: 1,
            });
          });

          const { first, second } = yield* twoPages(app.listImages);

          assert.lengthOf(first.generations, PAGE_SIZE);
          assert.lengthOf(second.generations, 1);
          assert.lengthOf(Array.dedupe([...keysOf(first), ...keysOf(second)]), PAGE_SIZE + 1);
          assertNone(second.nextCursor);
        });
      });

      it.effect('continues the groups after their cursor, one page of fifty at a time', () => {
        return Effect.gen(function* () {
          const app = yield* requestsInOneDraft(PAGE_SIZE + 1, (studio, ref) => {
            return studio.submitGroup({
              ...ref,
              count: 1,
            });
          });

          const { first, second } = yield* twoPages(app.listGroups);

          assert.lengthOf(first.generations, PAGE_SIZE);
          assert.lengthOf(second.generations, 1);
          assert.lengthOf(Array.dedupe([...keysOf(first), ...keysOf(second)]), PAGE_SIZE + 1);
          assertNone(second.nextCursor);
        });
      });
    });
  },
);
