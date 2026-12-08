import { assert, layer } from '@effect/vitest';
import { Array, Effect, Layer, Option } from 'effect';

import { ListFavorites, ListGroups, ListImages } from '#src/features/generations/client/listing-queries.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { LibrarySearchSchema } from '#src/shared/model/library-search.ts';
import { completed, requestedGroup } from '#tests/helpers/application-scenarios.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

/**
 * The listing queries over the in-process Studio RPC client.
 */
const queriesLayer = Layer.mergeAll(ListFavorites.layer, ListGroups.layer, ListImages.layer).pipe(Layer.provideMerge(studioClientLayer));

layer(queriesLayer, {
  buildPerTest: true,
})('Listing queries', (it) => {
  it.effect('lists every image of a group as the images page', () => {
    return Effect.gen(function* () {
      yield* requestedGroup(2);
      const listImages = yield* ListImages;

      const page = yield* listImages({});

      assert.lengthOf(page.generations, 2);
      assert.isTrue(Option.isNone(page.nextCursor));
    });
  });

  it.effect('lists no image whose prompt lacks the searched words', () => {
    return Effect.gen(function* () {
      yield* requestedGroup(2);
      const listImages = yield* ListImages;

      const page = yield* listImages({
        search: LibrarySearchSchema.make('no prompt holds these words'),
      });

      assert.lengthOf(page.generations, 0);
    });
  });

  it.effect('lists no favorite whose prompt lacks the searched words', () => {
    return Effect.gen(function* () {
      const { ref } = yield* completed;
      const studioRpcClient = yield* StudioRpcClient;
      const listFavorites = yield* ListFavorites;
      yield* studioRpcClient.Favorite(ref);

      const page = yield* listFavorites({
        search: LibrarySearchSchema.make('no prompt holds these words'),
      });

      assert.lengthOf(page.generations, 0);
    });
  });

  it.effect('lists the group itself as the groups page', () => {
    return Effect.gen(function* () {
      yield* requestedGroup(2);
      const listGroups = yield* ListGroups;

      const page = yield* listGroups({});

      assert.deepStrictEqual(
        Array.map(page.generations, (card) => {
          return card.kind;
        }),
        ['group'],
      );
    });
  });

  it.effect('lists only the favorites as the favorites page', () => {
    return Effect.gen(function* () {
      const { ref } = yield* completed;
      const studioRpcClient = yield* StudioRpcClient;
      const listFavorites = yield* ListFavorites;
      const before = yield* listFavorites({});

      yield* studioRpcClient.Favorite(ref);
      const after = yield* listFavorites({});

      assert.deepStrictEqual([before.generations.length, after.generations.length], [0, 1]);
    });
  });
});
