import { Command, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { Effect, Layer, Option, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { MarkFavorite, UnmarkFavorite } from '#src/features/generations/client/favorite-commands.ts';
import { ListFavorites } from '#src/features/generations/client/listing-queries.ts';
import { callFailureMessage } from '#src/shared/model/call-failure.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { FAVORITES_TAG } from '#src/shared/rpc/client/query-tags.ts';
import { completed } from '#tests/helpers/application-scenarios.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

/**
 * What the harness is told: a press of one of its buttons, and how the command it issued ended.
 */
const HarnessMessage = UiSchema.TaggedEnum({
  Answered: {
    favorite: Schema.Boolean,
  },
  ClickedMark: {},
  ClickedUnmark: {},
  Failed: {
    message: Schema.String,
  },
});

/**
 * The answer a favorite command ended with, as the harness shows it.
 */
const answered = Command.match({
  onFailure: (failure: typeof MarkFavorite.error.Type) => {
    return HarnessMessage.Failed({
      message: callFailureMessage(failure),
    });
  },
  onSuccess: (state: typeof MarkFavorite.success.Type) => {
    return HarnessMessage.Answered({
      favorite: state.favoritedAt !== undefined,
    });
  },
});

/**
 * A component that issues the favorite commands for the generation its props address and shows how many favorites
 * the favorites query holds, which only an invalidation refetches.
 */
const FavoriteHarness = Html.component({
  message: HarnessMessage,
  model: Schema.Struct({
    answer: Schema.String,
  }),
  name: 'FavoriteHarness',
  props: GenerationRefSchema,
  queries: {
    favorites: {
      args: () => {
        return {};
      },
      query: ListFavorites,
    },
  },
}).make({
  init: () => {
    return {
      answer: '',
    };
  },
  update: ($, message) => {
    return HarnessMessage.match(message, {
      Answered: ({ favorite }) => {
        return {
          answer: favorite ? 'favorite' : 'not a favorite',
        };
      },
      ClickedMark: () => {
        return $.run(MarkFavorite.make($.props).pipe(answered));
      },
      ClickedUnmark: () => {
        return $.run(UnmarkFavorite.make($.props).pipe(answered));
      },
      Failed: ({ message: failure }) => {
        return {
          answer: failure,
        };
      },
    });
  },
  view: (h, model) => {
    const count = Option.match(AsyncResult.value(h.queries.favorites), {
      onNone: () => {
        return 'loading';
      },
      onSome: (page) => {
        return `${page.generations.length} favorites`;
      },
    });

    return h.div(h.p.attr('data-testid', 'count').children(count), h.output.children(model.answer), h.button.on('click', HarnessMessage.ClickedMark()).children('Mark'), h.button.on('click', HarnessMessage.ClickedUnmark()).children('Unmark'));
  },
});

/**
 * The favorite commands and the favorites query over the in-process Studio RPC client, on the test host.
 */
const harnessLayer = Layer.mergeAll(ListFavorites.layer, MarkFavorite.layer, UnmarkFavorite.layer).pipe(Layer.provideMerge(studioClientLayer), Layer.provideMerge(TestHost.layer()));

/**
 * The favorites count the harness shows.
 */
const COUNT = Locator.testId('count');

layer(harnessLayer, {
  buildPerTest: true,
})('Favorite commands', (it) => {
  it.effect('marks a favorite and refetches the favorites it invalidates', () => {
    return Effect.gen(function* () {
      const { ref } = yield* completed;
      const play = yield* HtmlPlay.make(FavoriteHarness, ref);
      yield* play.expect(COUNT).toHaveText('0 favorites');

      yield* play.click('Mark');

      yield* play.expect(HtmlLocator.role('status')).toHaveText('favorite');
      yield* play.expect(COUNT).toHaveText('1 favorites');
    });
  });

  it.effect('unmarks a favorite and refetches the favorites it invalidates', () => {
    return Effect.gen(function* () {
      const { ref } = yield* completed;
      const play = yield* HtmlPlay.make(FavoriteHarness, ref);
      yield* play.click('Mark');
      yield* play.expect(COUNT).toHaveText('1 favorites');

      yield* play.click('Unmark');

      yield* play.expect(HtmlLocator.role('status')).toHaveText('not a favorite');
      yield* play.expect(COUNT).toHaveText('0 favorites');
    });
  });

  it('invalidates the favorites, queues the runs of one generation and patches nothing', () => {
    const ref = {
      draftId: GenerationRefSchema.fields.draftId.make('draft'),
      requestId: GenerationRefSchema.fields.requestId.make('request'),
    };

    const mark = MarkFavorite.make(ref);
    const unmark = UnmarkFavorite.make(ref);

    assert.deepStrictEqual([mark.invalidates, unmark.invalidates], [[FAVORITES_TAG], [FAVORITES_TAG]]);

    assert.deepStrictEqual([mark.mode, mark.optimistic], ['queue', []]);
    assert.isDefined(mark.groupKey);
    assert.strictEqual(mark.groupKey, unmark.groupKey);
  });
});
