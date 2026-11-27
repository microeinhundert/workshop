import { Query } from '@effect/ui';
import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Layer, Option, Struct } from 'effect';

import { GroupStatus } from '#src/features/generations/client/group-queries.ts';
import { ListFavorites } from '#src/features/generations/client/listing-queries.ts';
import type { GroupItemSchema } from '#src/features/generations/model/group-views.ts';
import { SetFavorite } from '#src/features/results/client/favorite-commands.ts';
import { ResultInfo } from '#src/features/results/client/result-queries.ts';
import { DraftIdSchema, GenerationRefSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { FAVORITES_TAG } from '#src/shared/rpc/client/query-tags.ts';
import { completed } from '#tests/helpers/application-scenarios.ts';
import { COUNT, FavoriteHarness, MARKED_AT, STAR } from '#tests/helpers/favorite-harness.ts';
import { group } from '#tests/helpers/group-states.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

/**
 * The generation's details and the favorites query over the in-process Studio RPC client, on the test host, beneath the
 * favorite command `command` provides.
 */
const withQueries = <Failure, Requirements>(command: Layer.Layer<SetFavorite, Failure, Requirements>) => {
  return command.pipe(Layer.provideMerge(Layer.mergeAll(ListFavorites.layer, ResultInfo.layer)), Layer.provideMerge(studioClientLayer), Layer.provideMerge(TestHost.layer()));
};

/**
 * The Studio failure a favorite command ends with when its generation is gone.
 */
const GONE = NotFoundError.make({
  message: 'Generation not found',
});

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

/**
 * How the harness's last command ended.
 */
const ANSWER = HtmlLocator.role('status');

layer(withQueries(SetFavorite.layer), {
  buildPerTest: true,
})('Favorite command', (it) => {
  it.effect('marks a favorite and refetches the queries that show favorite marks', () => {
    return Effect.gen(function* () {
      const { ref } = yield* completed;
      const play = yield* HtmlPlay.make(FavoriteHarness, ref);
      yield* play.expect(COUNT).toHaveText('0 favorites');

      yield* play.click('Mark');

      yield* play.expect(ANSWER).toHaveText('favorite');
      yield* play.expect(STAR).toHaveText('starred');
      yield* play.expect(COUNT).toHaveText('1 favorites');
    });
  });

  it.effect('unmarks a favorite and refetches the queries that show favorite marks', () => {
    return Effect.gen(function* () {
      const { ref } = yield* completed;
      const play = yield* HtmlPlay.make(FavoriteHarness, ref);
      yield* play.click('Mark');
      yield* play.expect(COUNT).toHaveText('1 favorites');

      yield* play.click('Unmark');

      yield* play.expect(ANSWER).toHaveText('not a favorite');
      yield* play.expect(STAR).toHaveText('unstarred');
      yield* play.expect(COUNT).toHaveText('0 favorites');
    });
  });

  it.effect('saves the last of two choices issued at once', () => {
    return Effect.gen(function* () {
      const { ref } = yield* completed;
      const play = yield* HtmlPlay.make(FavoriteHarness, ref);

      yield* play.click('Choose twice');

      yield* play.expect(ANSWER).toHaveText('not a favorite');
      yield* play.expect(STAR).toHaveText('unstarred');
      yield* play.expect(COUNT).toHaveText('0 favorites');
    });
  });

  it('invalidates the favorites and queues the choices of one generation', () => {
    const ref = {
      draftId: GenerationRefSchema.fields.draftId.make('draft'),
      requestId: GenerationRefSchema.fields.requestId.make('request'),
    };

    const mark = SetFavorite.make({
      ...ref,
      favoritedAt: MARKED_AT,
    });

    const unmark = SetFavorite.make(ref);

    assert.deepStrictEqual([mark.invalidates, unmark.invalidates], [[FAVORITES_TAG], [FAVORITES_TAG]]);
    assert.strictEqual(mark.mode, 'queue');
    assert.isDefined(mark.groupKey);
    assert.strictEqual(mark.groupKey, unmark.groupKey);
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
)('Favorite command while it is saved', (it) => {
  it.effect('shows the chosen state before the Worker answers', () => {
    return Effect.gen(function* () {
      const { ref } = yield* completed;
      const play = yield* HtmlPlay.make(FavoriteHarness, ref);
      yield* play.expect(STAR).toHaveText('unstarred');

      yield* play.click('Mark');

      yield* play.expect(STAR).toHaveText('starred');
      yield* play.expect(ANSWER).toHaveText('');
    });
  });
});

layer(
  withQueries(
    SetFavorite.toLayer(() => {
      return Effect.fail(GONE);
    }),
  ),
  {
    buildPerTest: true,
  },
)('Favorite command that fails', (it) => {
  it.effect('shows the saved state again and the failure', () => {
    return Effect.gen(function* () {
      const { ref } = yield* completed;
      const play = yield* HtmlPlay.make(FavoriteHarness, ref);
      yield* play.expect(STAR).toHaveText('unstarred');

      yield* play.click('Mark');

      yield* play.expect(ANSWER).toHaveText('Generation not found');
      yield* play.expect(STAR).toHaveText('unstarred');
      yield* play.expect(COUNT).toHaveText('0 favorites');
    });
  });
});
