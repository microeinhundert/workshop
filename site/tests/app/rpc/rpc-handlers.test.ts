import { layer } from '@effect/vitest';
import { Array, Effect, Layer, Option, Schema, Stream, String } from 'effect';
import { Hydration } from 'effect/reactivity';
import { RpcTest } from 'effect/rpc';
import { expect } from 'vite-plus/test';

import { ORIGIN } from '#tests/helpers/addresses.ts';
import { applicationLayer, completed, prepared } from '#tests/helpers/application.ts';
import { studioRpcHandlers } from '@/app/rpc/rpc-handlers';
import { PAGE_HYDRATION } from '@/app/views/page-seeds';
import { asViewer } from '@/app/views/viewer';
import { galleryQuery, groupStatusQuery, resultInfoQuery } from '@/shared/rpc/studio-queries';
import { StudioRpcs } from '@/shared/rpc/studio-rpcs';

/**
 * The Studio RPC handlers on the in-memory application, called as the fixture user.
 */
const handlersLayer = studioRpcHandlers.pipe(Layer.provideMerge(applicationLayer));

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

/**
 * Prepares a draft and requests a group of the given size from it, returning the group's address.
 */
const requestedGroup = Effect.fnUntraced(function* (count: number) {
  const { app, ref } = yield* prepared;
  yield* app.submitGroup(ref, count);

  return { draft_id: ref.draftId, request_id: ref.requestId };
});

layer(handlersLayer, { buildPerTest: true })('Studio RPC handlers', (it) => {
  it.effect('reports a group’s saved status with its prompt', () => {
    return Effect.gen(function* () {
      const address = yield* requestedGroup(2);
      const client = yield* RpcTest.makeClient(StudioRpcs);
      const group = yield* client.GroupStatus(address);
      expect([group.count, group.items.length, group.prompt_details.source]).toStrictEqual([2, 2, 'submitted']);
    });
  });

  it.effect('streams a group’s progress until it settles, linked on the caller’s origin', () => {
    return Effect.gen(function* () {
      const address = yield* requestedGroup(1);
      const client = yield* RpcTest.makeClient(StudioRpcs);
      const states = yield* Stream.runCollect(client.GroupProgress(address));

      const settled = Option.map(Array.last(states), (state) => {
        return [state.counts.ready, state.polling.continue_polling, String.startsWith(ORIGIN)(state.view_url)];
      });

      expect(settled).toStrictEqual(Option.some([1, false, true]));
    });
  });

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

  it.effect('reports a rejected key as a typed failure', () => {
    return Effect.gen(function* () {
      const client = yield* RpcTest.makeClient(StudioRpcs);
      const failure = yield* Effect.flip(client.Connect({ key: 'short' }));
      expect(failure._tag).toBe('ValidationError');
    });
  });
});
