import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { Array, Effect, Option, pipe, Redacted, Stream, String } from 'effect';
import { RpcTest } from 'effect/rpc';

import { RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { StudioRpcs } from '#src/shared/rpc/contract/studio-rpcs.ts';
import { ORIGIN } from '#tests/helpers/addresses.ts';
import { completed, requestedGroup, submitted } from '#tests/helpers/application-scenarios.ts';
import { handlersLayer } from '#tests/helpers/rpc-handlers-layer.ts';

layer(handlersLayer, {
  buildPerTest: true,
})('Studio RPC handlers', (it) => {
  it.effect('reports a group’s saved status with its prompt', () => {
    return Effect.gen(function* () {
      const address = yield* requestedGroup(2);
      const client = yield* RpcTest.makeClient(StudioRpcs);

      const group = yield* client.GroupStatus(address);

      assert.deepStrictEqual([group.count, group.items.length, group.promptDetails.source], [2, 2, 'submitted']);
    });
  });

  it.effect('streams a group’s progress until it settles, linked on the caller’s origin', () => {
    return Effect.gen(function* () {
      const address = yield* requestedGroup(1);
      const client = yield* RpcTest.makeClient(StudioRpcs);

      const states = yield* Stream.runCollect(client.GroupProgress(address));

      const settled = Option.map(Array.last(states), (state) => {
        return [state.counts.ready, state.polling.continuePolling, pipe(state.viewUrl, String.startsWith(ORIGIN))];
      });

      assertSome(settled, [1, false, true]);
    });
  });

  it.effect('repeats a generation into a new group with it', () => {
    return Effect.gen(function* () {
      const { ref } = yield* completed;
      const client = yield* RpcTest.makeClient(StudioRpcs);

      const repeat = yield* client.Repeat({
        ...ref,
        repeatRequestId: RequestIdSchema.make('repeat-1'),
      });

      assert.deepStrictEqual([repeat.requestId, repeat.repeatOf], ['repeat-1', ref.requestId]);
      assert.isDefined(repeat.groupId);
    });
  });

  it.effect('adds the requested number of images to a group', () => {
    return Effect.gen(function* () {
      const address = yield* requestedGroup(1);
      const client = yield* RpcTest.makeClient(StudioRpcs);

      const group = yield* client.AddToGroup({
        ...address,
        additionRequestId: RequestIdSchema.make('more'),
        count: 2,
      });

      assert.deepStrictEqual([group.count, group.submissionRemaining], [3, false]);
    });
  });

  it.effect('streams a generation’s progress until it is ready', () => {
    return Effect.gen(function* () {
      const { ref } = yield* submitted;
      const client = yield* RpcTest.makeClient(StudioRpcs);

      const outcomes = yield* Stream.runCollect(client.GenerationProgress(ref));

      const settled = Option.map(Array.last(outcomes), (outcome) => {
        return [outcome.status, outcome.polling.continuePolling];
      });

      assertSome(settled, ['Ready', false]);
    });
  });

  it.effect('lists a group’s images and the group itself, linked on the caller’s origin', () => {
    return Effect.gen(function* () {
      const address = yield* requestedGroup(2);
      const client = yield* RpcTest.makeClient(StudioRpcs);
      yield* Stream.runDrain(client.GroupProgress(address));

      const images = yield* client.ListImages({});
      const groups = yield* client.ListGroups({});

      const cards = Array.map(Array.appendAll(images.generations, groups.generations), (card) => {
        return [card.kind, Option.exists(Option.fromUndefinedOr(card.viewUrl), String.startsWith(ORIGIN))];
      });

      assert.deepStrictEqual(cards, [
        ['single', true],
        ['single', true],
        ['group', true],
      ]);
    });
  });

  it.effect('reports a rejected key as a typed failure', () => {
    return Effect.gen(function* () {
      const client = yield* RpcTest.makeClient(StudioRpcs);

      const failure = yield* Effect.flip(
        client.Connect({
          key: Redacted.make('short'),
        }),
      );

      assert.strictEqual(failure._tag, 'ValidationError');
    });
  });
});
