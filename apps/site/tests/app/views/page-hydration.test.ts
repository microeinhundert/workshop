import { assert, layer } from '@effect/vitest';
import { Array, Effect, Schema } from 'effect';
import { Hydration } from 'effect/reactivity';
import { RpcTest } from 'effect/rpc';

import { PAGE_HYDRATION } from '#src/app/views/page-hydration.ts';
import { asViewer } from '#src/app/views/viewer.ts';
import { favoritesQuery, groupsQuery, groupStatusQuery, imagesQuery, resultInfoQuery } from '#src/shared/rpc/client/studio-queries.ts';
import { StudioRpcs } from '#src/shared/rpc/contract/studio-rpcs.ts';
import { completed, requestedGroup } from '#tests/helpers/application-scenarios.ts';
import { handlersLayer } from '#tests/helpers/rpc-handlers-layer.ts';

/**
 * A seeded query result as the page carries it: the encoded success, without the time it was loaded at.
 */
const SeededSuccessSchema = Schema.TaggedStruct('Success', {
  value: Schema.Json,
});

/**
 * The keys and encoded successes a page's hydration carries.
 */
const seededValues = (hydration: readonly Hydration.DehydratedAtom[]) => {
  return Array.map(Hydration.toValues(hydration), (entry) => {
    return [entry.key, Schema.decodeUnknownOption(SeededSuccessSchema)(entry.value)];
  });
};

layer(handlersLayer, {
  buildPerTest: true,
})('Page seeds', (it) => {
  it.effect('seeds the favorites page with the answer its RPC gives', () => {
    return Effect.gen(function* () {
      const { ref: address } = yield* completed;
      const client = yield* RpcTest.makeClient(StudioRpcs);
      yield* client.Favorite(address);
      const answered = yield* client.ListFavorites({});

      const seeded = yield* asViewer(PAGE_HYDRATION.favorites({}));

      assert.deepStrictEqual(seededValues(seeded), seededValues(favoritesQuery.seed({}, answered)));
    });
  });

  it.effect('seeds the images page with the answer its RPC gives', () => {
    return Effect.gen(function* () {
      yield* requestedGroup(2);
      const client = yield* RpcTest.makeClient(StudioRpcs);
      const answered = yield* client.ListImages({});

      const seeded = yield* asViewer(PAGE_HYDRATION.images({}));

      assert.lengthOf(answered.generations, 2);
      assert.deepStrictEqual(seededValues(seeded), seededValues(imagesQuery.seed({}, answered)));
    });
  });

  it.effect('seeds the groups page with the answer its RPC gives', () => {
    return Effect.gen(function* () {
      yield* requestedGroup(2);
      const client = yield* RpcTest.makeClient(StudioRpcs);
      const answered = yield* client.ListGroups({});

      const seeded = yield* asViewer(PAGE_HYDRATION.groups({}));

      assert.lengthOf(answered.generations, 1);
      assert.deepStrictEqual(seededValues(seeded), seededValues(groupsQuery.seed({}, answered)));
    });
  });

  it.effect('seeds the group page with the answer its RPC gives', () => {
    return Effect.gen(function* () {
      const address = yield* requestedGroup(2);
      const client = yield* RpcTest.makeClient(StudioRpcs);
      const answered = yield* client.GroupStatus(address);

      const seeded = yield* asViewer(PAGE_HYDRATION.group(address));

      assert.deepStrictEqual(seededValues(seeded), seededValues(groupStatusQuery.seed(address, answered)));
    });
  });

  it.effect('seeds the result page with the answer its RPC gives', () => {
    return Effect.gen(function* () {
      const { ref: address } = yield* completed;
      const client = yield* RpcTest.makeClient(StudioRpcs);
      const answered = yield* client.ResultInfo(address);

      const seeded = yield* asViewer(PAGE_HYDRATION.result(address));

      assert.deepStrictEqual(seededValues(seeded), seededValues(resultInfoQuery.seed(address, answered)));
    });
  });
});
