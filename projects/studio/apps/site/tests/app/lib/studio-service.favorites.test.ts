import { assert, layer } from '@effect/vitest';
import { firstOf } from '@microeinhundert/test-kit/shared/lib/first-of.ts';
import { Array, DateTime, Duration, Effect, Struct } from 'effect';
import { TestClock } from 'effect/testing';

import { generationRef } from '#tests/helpers/addresses.ts';
import { applicationLayer } from '#tests/helpers/application-fixture.ts';
import { completed, memberRef, startedGroup } from '#tests/helpers/application-scenarios.ts';

/**
 * When the favorites of these tests are marked: the test clock's start.
 */
const FAVORITED = DateTime.makeUnsafe(0);

layer(applicationLayer, {
  buildPerTest: true,
})('Favorites', (it) => {
  it.effect('marks a finished generation a favorite, which its listing card and result show', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;

      const state = yield* app.favorite(ref);

      const listing = yield* app.listGenerations({});
      const info = yield* app.resultInfo(ref);
      assert.deepStrictEqual(state, {
        ...ref,
        favoritedAt: FAVORITED,
      });
      const card = yield* firstOf(listing.generations);
      assert.deepInclude(card, {
        favoritedAt: FAVORITED,
      });
      assert.deepStrictEqual(info.favoritedAt, FAVORITED);
    });
  });

  it.effect('unmarks a favorite, which then leaves the favorites listing', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;
      yield* app.favorite(ref);

      const state = yield* app.unfavorite(ref);

      const favorites = yield* app.listFavorites({});
      assert.deepStrictEqual(state, ref);
      assert.lengthOf(favorites.generations, 0);
    });
  });

  it.effect('lists favorites newest favorite first', () => {
    return Effect.gen(function* () {
      const first = yield* completed;
      const second = yield* completed;
      yield* first.app.favorite(second.ref);
      yield* TestClock.adjust(Duration.minutes(1));
      yield* first.app.favorite(first.ref);

      const favorites = yield* first.app.listFavorites({});

      assert.deepStrictEqual(Array.map(favorites.generations, Struct.get('draftId')), [first.ref.draftId, second.ref.draftId]);
    });
  });

  it.effect('marks a group member a favorite, which its group page shows', () => {
    return Effect.gen(function* () {
      const { app, group, ref } = yield* startedGroup(2);
      const member = yield* memberRef(group, 1);

      yield* app.favorite(member);

      const status = yield* app.groupStatus(ref);
      const favorites = yield* app.listFavorites({});
      assert.deepStrictEqual(Array.map(status.items, Struct.get('favoritedAt')), [undefined, FAVORITED]);
      assert.deepStrictEqual(Array.map(favorites.generations, Struct.get('requestId')), [member.requestId]);
    });
  });

  it.effect('clears the favorite of a deleted generation and refuses to mark it again', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;
      yield* app.favorite(ref);

      yield* app.deleteGeneration(ref);

      const failure = yield* Effect.flip(app.favorite(ref));
      const favorites = yield* app.listFavorites({});
      assert.deepStrictEqual([failure._tag, failure.message], ['NotFoundError', 'Generation not found']);
      assert.lengthOf(favorites.generations, 0);
    });
  });

  it.effect('refuses to mark an unknown generation or a group', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* startedGroup(1);

      const failures = yield* Effect.forEach(
        [generationRef(draft.id, 'never-submitted'), ref],
        (address) => {
          return Effect.flip(app.favorite(address));
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(Array.map(failures, Struct.get('_tag')), ['NotFoundError', 'NotFoundError']);
    });
  });
});
