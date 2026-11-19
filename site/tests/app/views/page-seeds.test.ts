import { layer } from '@effect/vitest';
import { Array, Effect, Schema } from 'effect';
import { Hydration } from 'effect/reactivity';
import { RpcTest } from 'effect/rpc';
import { expect } from 'vite-plus/test';

import { completed, requestedGroup } from '#tests/helpers/application-scenarios.ts';
import { handlersLayer } from '#tests/helpers/rpc-handlers-layer.ts';
import { PAGE_HYDRATION } from '@/app/views/page-seeds';
import { asViewer } from '@/app/views/viewer';
import { galleryQuery, groupStatusQuery, resultInfoQuery } from '@/shared/rpc/studio-queries';
import { StudioRpcs } from '@/shared/rpc/studio-rpcs';

/**
 * A seeded query result as the page carries it: the encoded success, without the time it was loaded at.
 */
const SeededSuccessSchema = Schema.TaggedStruct('Success', { value: Schema.Json });

/**
 * The keys and encoded successes a page's hydration carries.
 */
const seededValues = (hydration: readonly Hydration.DehydratedAtom[]) => {
  return Array.map(Hydration.toValues(hydration), (entry) => {
    return [entry.key, Schema.decodeUnknownOption(SeededSuccessSchema)(entry.value)];
  });
};

layer(handlersLayer, { buildPerTest: true })('Page seeds', (it) => {
  it.effect('seeds the gallery page with the answer its RPC gives', () => {
    return Effect.gen(function* () {
      yield* completed;
      const client = yield* RpcTest.makeClient(StudioRpcs);
      const answered = yield* client.ListGenerations({});
      const seeded = yield* asViewer(PAGE_HYDRATION.gallery({}));
      expect(seededValues(seeded)).toStrictEqual(seededValues(galleryQuery.seed({}, answered)));
    });
  });

  it.effect('seeds the group page with the answer its RPC gives', () => {
    return Effect.gen(function* () {
      const address = yield* requestedGroup(2);
      const client = yield* RpcTest.makeClient(StudioRpcs);
      const answered = yield* client.GroupStatus(address);
      const seeded = yield* asViewer(PAGE_HYDRATION.group(address));
      expect(seededValues(seeded)).toStrictEqual(seededValues(groupStatusQuery.seed(address, answered)));
    });
  });

  it.effect('seeds the result page with the answer its RPC gives', () => {
    return Effect.gen(function* () {
      const { ref } = yield* completed;
      const address = { draft_id: ref.draftId, request_id: ref.requestId };
      const client = yield* RpcTest.makeClient(StudioRpcs);
      const answered = yield* client.ResultInfo(address);
      const seeded = yield* asViewer(PAGE_HYDRATION.result(address));
      expect(seededValues(seeded)).toStrictEqual(seededValues(resultInfoQuery.seed(address, answered)));
    });
  });
});
