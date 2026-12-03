import { assert, layer } from '@effect/vitest';
import { structuredLogs } from '@microeinhundert/test-kit/features/logs/lib/structured-logs.ts';
import { Array, Effect, Fiber, Layer, Predicate, Stream } from 'effect';
import { TestClock, TestConsole } from 'effect/testing';

import { pollGroups } from '#src/features/generations/client/group-polls.ts';
import { pageGroups } from '#src/features/generations/model/group-folders.ts';
import { MAX_POLL_WAIT } from '#src/features/generations/model/polling-policy.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { requestedGroup } from '#tests/helpers/application-scenarios.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

/**
 * The ready members the groups listing shows for each of its groups.
 */
const listedReady = Effect.gen(function* () {
  const studioRpcClient = yield* StudioRpcClient;
  const page = yield* studioRpcClient.ListGroups({});

  return Array.map(pageGroups(page), (card) => {
    return card.counts.ready;
  });
});

layer(Layer.merge(studioClientLayer, structuredLogs), {
  buildPerTest: true,
})('Group polls', (it) => {
  it.effect('bring the saved summary of the groups they poll up to date, which reading the listing alone never does', () => {
    return Effect.gen(function* () {
      const ref = yield* requestedGroup(2);
      const studioRpcClient = yield* StudioRpcClient;
      const stale = yield* listedReady;

      yield* pollGroups(studioRpcClient, [ref]);
      const fresh = yield* listedReady;

      assert.deepStrictEqual([stale, fresh], [[0], [2]]);
    });
  });

  it.effect('go on past a group whose poll failed', () => {
    return Effect.gen(function* () {
      const ref = yield* requestedGroup(2);
      const studioRpcClient = yield* StudioRpcClient;

      yield* pollGroups(studioRpcClient, [generationRef(ref.draftId, 'missing-group'), ref]);
      const ready = yield* listedReady;

      assert.deepStrictEqual(ready, [2]);
    });
  });

  it.effect('go on past a group whose poll died, which would otherwise interrupt the groups polled beside it', () => {
    return Effect.gen(function* () {
      const ref = yield* requestedGroup(2);
      const studioRpcClient = yield* StudioRpcClient;
      const dying = generationRef(ref.draftId, 'dying-group');

      const dyingClient = {
        GroupProgress: (group: GenerationRef) => {
          if (group.requestId === dying.requestId) {
            return Stream.die('boom');
          }

          return studioRpcClient.GroupProgress(group);
        },
      };

      yield* pollGroups(dyingClient, [dying, ref]);
      const ready = yield* listedReady;
      const lines = yield* TestConsole.logLines;

      assert.deepStrictEqual(ready, [2]);
      assert.isTrue(
        Array.some(lines, (line) => {
          return Predicate.hasProperty(line, 'message') && line.message === 'group_poll_failed';
        }),
      );
    });
  });

  it.effect('stop waiting for a group whose poll never returns and log it, so the round ends and the hang shows', () => {
    return Effect.gen(function* () {
      const ref = yield* requestedGroup(2);

      const hangingClient = {
        GroupProgress: () => {
          return Stream.never;
        },
      };

      const round = yield* Effect.forkChild(pollGroups(hangingClient, [ref]));

      yield* TestClock.adjust(MAX_POLL_WAIT);
      const ended = yield* Fiber.join(round).pipe(Effect.as(true));
      const lines = yield* TestConsole.logLines;

      assert.isTrue(ended);
      assert.isTrue(
        Array.some(lines, (line) => {
          return Predicate.hasProperty(line, 'message') && line.message === 'group_poll_failed';
        }),
      );
    });
  });
});
