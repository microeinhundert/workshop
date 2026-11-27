// @vitest-environment happy-dom
import { Query } from '@effect/ui';
import { HtmlPlay, ssr } from '@effect/ui/html/testing';
import { Story, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { Array, DateTime, Effect, Layer, Option, Schema, Struct } from 'effect';

import { GroupStatus } from '#src/features/generations/client/group-queries.ts';
import { ListFavorites } from '#src/features/generations/client/listing-queries.ts';
import type { GroupItemSchema } from '#src/features/generations/model/group-views.ts';
import { ResultInfo } from '#src/features/results/client/result-queries.ts';
import { FavoriteToggle, FavoriteToggleMessage, FavoriteToggleModel, FavoriteToggleNoDeps, ReadPressTime, SetFavorite } from '#src/features/results/ui/favorite-toggle/favorite-toggle.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { FAVORITES_TAG } from '#src/shared/rpc/client/query-tags.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { completed } from '#tests/helpers/application-scenarios.ts';
import { COUNT, STAR, StarredPage, TOGGLE } from '#tests/helpers/favorite-harness.ts';
import { group } from '#tests/helpers/group-states.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

/**
 * The time a choice in the command tests marks a favorite at.
 */
const MARKED_AT = DateTime.makeUnsafe('2026-01-01T00:00:00Z');

/**
 * The generation the stand-alone star marks.
 */
const GENERATION = generationRef('draft', 'job');

/**
 * The stand-alone star's generation, chosen a favorite.
 */
const MARKED = {
  ...GENERATION,
  favoritedAt: MARKED_AT,
};

/**
 * The Studio failure a save ends with when its generation is gone.
 */
const GONE = NotFoundError.make({
  message: 'Generation not found',
});

/**
 * The page's details and the favorites query over the in-process Studio RPC client, on the test host, beneath the
 * favorite command `command` provides.
 */
const withQueries = <Failure, Requirements>(command: Layer.Layer<SetFavorite, Failure, Requirements>) => {
  return command.pipe(Layer.provideMerge(Layer.mergeAll(ListFavorites.layer, ResultInfo.layer)), Layer.provideMerge(studioClientLayer), Layer.provideMerge(TestHost.layer()));
};

/**
 * A finished member of the group the patch test shows, with the given request ID.
 */
const member = (requestId: string): typeof GroupItemSchema.Type => {
  return {
    draftId: DraftIdSchema.make('draft'),
    error: Option.none(),
    index: 0,
    requestId: RequestIdSchema.make(requestId),
    status: 'Ready',
  };
};

layer(withQueries(SetFavorite.layer), {
  buildPerTest: true,
})('Favorite toggle', (it) => {
  it.effect('marks the generation a favorite and refetches the queries that show favorite marks', () => {
    return Effect.gen(function* () {
      const { ref } = yield* completed;
      const play = yield* HtmlPlay.make(StarredPage, ref);
      yield* play.expect(COUNT).toHaveText('0 favorites');
      yield* play.expect(TOGGLE).toHaveAttributes({
        'aria-label': 'Add to favorites',
        'aria-pressed': 'false',
      });

      yield* play.click(TOGGLE);

      yield* play.expect(STAR).toHaveText('starred');
      yield* play.expect(COUNT).toHaveText('1 favorites');
      yield* play.expect(TOGGLE).toHaveAttributes({
        'aria-label': 'Remove from favorites',
        'aria-pressed': 'true',
        title: 'Remove from favorites',
      });
    });
  });

  it.effect('unmarks a favorite and refetches the queries that show favorite marks', () => {
    return Effect.gen(function* () {
      const { ref } = yield* completed;
      const play = yield* HtmlPlay.make(StarredPage, ref);
      yield* play.click(TOGGLE);
      yield* play.expect(COUNT).toHaveText('1 favorites');

      yield* play.click(TOGGLE);

      yield* play.expect(STAR).toHaveText('unstarred');
      yield* play.expect(COUNT).toHaveText('0 favorites');
      yield* play.expect(TOGGLE).toHaveAttribute('aria-pressed', 'false');
    });
  });

  it.effect('passes every accessibility check, unpressed and pressed', () => {
    return Effect.gen(function* () {
      const unpressed = yield* ssr(FavoriteToggle, {
        generation: GENERATION,
      });

      const pressed = yield* ssr(FavoriteToggle, {
        generation: MARKED,
      });

      const violations = [...(yield* accessibilityViolations(unpressed.container)), ...(yield* accessibilityViolations(pressed.container))];

      assert.deepStrictEqual(violations, []);
      assert.strictEqual(pressed.container.querySelector('button')?.getAttribute('aria-pressed'), 'true');
    });
  });

  it.effect('reads the press time into the choice it saves, and every press in the order it came', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(FavoriteToggleNoDeps, {
        generation: GENERATION,
      });

      story
        .send(FavoriteToggleMessage.ClickedToggle())
        .send(FavoriteToggleMessage.ClickedToggle())
        .expectHas(
          ReadPressTime.make({
            ...GENERATION,
            favorite: true,
          }),
        )
        .expectHas(
          ReadPressTime.make({
            ...GENERATION,
            favorite: false,
          }),
        )
        .resolve(
          ReadPressTime,
          FavoriteToggleMessage.CompletedReadPressTime({
            choice: MARKED,
          }),
        )
        .resolve(
          ReadPressTime,
          FavoriteToggleMessage.CompletedReadPressTime({
            choice: GENERATION,
          }),
        )
        .expectHas(SetFavorite.make(MARKED))
        .expectHas(SetFavorite.make(GENERATION))
        .resolve(SetFavorite, FavoriteToggleMessage.SucceededSetFavorite())
        .resolve(SetFavorite, FavoriteToggleMessage.SucceededSetFavorite());

      assert.deepStrictEqual(story.model.choice, Option.none());
    });
  });

  it.effect('keeps a choice only until its save is issued, so the star then follows its props', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(FavoriteToggleNoDeps, {
        generation: GENERATION,
      });

      story
        .send(FavoriteToggleMessage.ClickedToggle())
        .send(FavoriteToggleMessage.ClickedToggle())
        .resolve(
          ReadPressTime,
          FavoriteToggleMessage.CompletedReadPressTime({
            choice: MARKED,
          }),
        );

      assert.deepStrictEqual(story.model.choice, Option.some(false));

      story.resolve(
        ReadPressTime,
        FavoriteToggleMessage.CompletedReadPressTime({
          choice: GENERATION,
        }),
      );

      assert.deepStrictEqual(story.model.choice, Option.none());

      story.resolve(SetFavorite, FavoriteToggleMessage.SucceededSetFavorite()).resolve(SetFavorite, FavoriteToggleMessage.SucceededSetFavorite());

      assert.deepStrictEqual(story.model, {
        choice: Option.none(),
        failure: Option.none(),
      });
    });
  });

  it('invalidates the favorites and queues the presses and choices of one generation', () => {
    const mark = SetFavorite.make(MARKED);

    const unmark = SetFavorite.make(GENERATION);

    const read = ReadPressTime.make({
      ...GENERATION,
      favorite: true,
    });

    assert.deepStrictEqual([mark.invalidates, unmark.invalidates], [[FAVORITES_TAG], [FAVORITES_TAG]]);
    assert.deepStrictEqual([mark.mode, read.mode], ['queue', 'queue']);
    assert.isDefined(mark.groupKey);
    assert.strictEqual(mark.groupKey, unmark.groupKey);
    assert.strictEqual(read.groupKey, mark.groupKey);
  });

  it('marks only the chosen member of a group the choice addresses', () => {
    const state = group({
      items: [member('job-1'), member('job-2')],
    });

    const mark = SetFavorite.make({
      ...Struct.pick(member('job-1'), ['draftId', 'requestId']),
      favoritedAt: MARKED_AT,
    });

    const shown = Query.applyPatches(mark.optimistic, GroupStatus, Struct.pick(state, ['draftId', 'requestId']), state);

    assert.deepStrictEqual(
      Array.map(shown.items, (item) => {
        return item.favoritedAt;
      }),
      [MARKED_AT, undefined],
    );
  });

  it.effect('keeps no choice or failure in a history entry, so a star restored after Back shows the saved state', () => {
    return Effect.gen(function* () {
      const { restore } = FavoriteToggleNoDeps.definition;
      const save = yield* Effect.fromNullishOr(restore === false ? undefined : restore);

      const saved = yield* Schema.decodeUnknownEffect(FavoriteToggleModel)(
        save(
          {
            choice: Option.some(true),
            failure: Option.some(GONE.message),
          },
          {
            generation: GENERATION,
          },
        ),
      );

      assert.deepStrictEqual(saved, {
        choice: Option.none(),
        failure: Option.none(),
      });
    });
  });
});

layer(
  withQueries(
    SetFavorite.toLayer(() => {
      return Effect.never;
    }),
  ),
  {
    buildPerTest: true,
  },
)('Favorite toggle while it saves', (it) => {
  it.effect('shows the chosen state in the star and the details before the Worker answers', () => {
    return Effect.gen(function* () {
      const { ref } = yield* completed;
      const play = yield* HtmlPlay.make(StarredPage, ref);
      yield* play.expect(STAR).toHaveText('unstarred');

      yield* play.click(TOGGLE);

      yield* play.expect(STAR).toHaveText('starred');
      yield* play.expect(TOGGLE).toHaveAttribute('aria-pressed', 'true');
      yield* play.expect(COUNT).toHaveText('0 favorites');
    });
  });
});

layer(withQueries(SetFavorite.layer), {
  buildPerTest: true,
})('Favorite toggle that fails to save', (it) => {
  it.effect('shows the saved state again and names the failure in its title', () => {
    return Effect.gen(function* () {
      const { ref } = yield* completed;

      const play = yield* HtmlPlay.make(StarredPage, {
        ...ref,
        requestId: RequestIdSchema.make('gone'),
      });

      yield* play.expect(STAR).toHaveText('loading');

      yield* play.click(TOGGLE);

      yield* play.expect(TOGGLE).toHaveAttributes({
        'aria-label': 'Add to favorites',
        'aria-pressed': 'false',
        title: GONE.message,
      });
      yield* play.expect(COUNT).toHaveText('0 favorites');
    });
  });
});
