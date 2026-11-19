import { layer } from '@effect/vitest';
import { Array, Effect, Layer, Option, Stream, String } from 'effect';
import { RpcTest } from 'effect/rpc';
import { expect } from 'vite-plus/test';

import { studioRpcHandlers } from '@/app/rpc/rpc-handlers';
import { StudioRpcs } from '@/shared/rpc/studio-rpcs';

import { ORIGIN } from './helpers/addresses.ts';
import { applicationLayer, prepared } from './helpers/application.ts';

/**
 * The Studio RPC handlers on the in-memory application, called as the fixture user.
 */
const handlersLayer = studioRpcHandlers.pipe(Layer.provideMerge(applicationLayer));

/**
 * Prepares a draft and requests a group of the given size from it, returning the group's address.
 */
const requestedGroup = Effect.fnUntraced(function* (count: number) {
  const { app, ref } = yield* prepared;
  yield* app.generateBulk(ref, count);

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

  it.effect('reports a rejected key as a typed failure', () => {
    return Effect.gen(function* () {
      const client = yield* RpcTest.makeClient(StudioRpcs);
      const failure = yield* Effect.flip(client.Connect({ key: 'short' }));
      expect(failure._tag).toBe('ValidationError');
    });
  });
});
