import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Fiber, Function, MutableRef } from 'effect';
import { TestClock } from 'effect/testing';

import { WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { trackGeneration } from '#src/app/ui/widget-generation-tracking.ts';
import { HostRequestFailed } from '#src/shared/client/mcp-apps/mcp-apps-failures.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { BridgeRequest, recordingBridge, SAVED_RESULT } from '#tests/helpers/recording-bridge.ts';

/**
 * The generation the card tracks.
 */
const GENERATION = {
  draftId: DraftIdSchema.make('draft-1'),
  requestId: RequestIdSchema.make('request-1'),
};

/**
 * The poll of the generation, as the widget asks the host for it.
 */
const POLL = BridgeRequest.CallTool({
  call: {
    arguments: {
      draftId: 'draft-1',
      requestId: 'request-1',
      waitSeconds: 20,
    },
    name: 'compose_poll',
  },
});

/**
 * A poll the host itself fails, which the same poll may not meet again.
 */
const hostFailed = Effect.fail(
  HostRequestFailed.make({
    message: 'The host is busy.',
    retryable: true,
  }),
);

/**
 * A poll the tool refuses.
 */
const toolRefused = Effect.fail(
  HostRequestFailed.make({
    message: 'The generation is not yours.',
  }),
);

describe('Widget generation tracking', () => {
  it.effect('polls the generation after a pause of two seconds and answers the tool result of where it stands', () => {
    return Effect.gen(function* () {
      const { bridge, requests } = recordingBridge();
      const tracking = yield* Effect.forkChild(trackGeneration(bridge, GENERATION));

      yield* TestClock.adjust(Duration.seconds(1));
      assert.deepStrictEqual(MutableRef.get(requests), []);

      yield* TestClock.adjust(Duration.seconds(1));

      const answer = yield* Fiber.join(tracking);

      assert.deepStrictEqual(
        answer,
        WidgetAppMessage.SucceededTrackGeneration({
          result: SAVED_RESULT,
        }),
      );
      assert.deepStrictEqual(MutableRef.get(requests), [POLL]);
    });
  });

  it.effect('ends the tracking after a first poll and four more that the host failed', () => {
    return Effect.gen(function* () {
      const { bridge, requests } = recordingBridge({
        callTool: Function.constant(hostFailed),
      });

      const tracking = yield* Effect.forkChild(trackGeneration(bridge, GENERATION));

      yield* TestClock.adjust(Duration.minutes(5));

      const answer = yield* Fiber.join(tracking);

      assert.deepStrictEqual(answer, WidgetAppMessage.FailedTrackGeneration());
      assert.deepStrictEqual(MutableRef.get(requests), [POLL, POLL, POLL, POLL, POLL]);
    });
  });

  it.effect('ends the tracking 190 seconds after it began on a host that answers no poll, and not a second sooner', () => {
    return Effect.gen(function* () {
      const { bridge, requests } = recordingBridge({
        callTool: Function.constant(Effect.never),
      });

      const ended = MutableRef.make(false);

      const tracking = yield* Effect.forkChild(
        Effect.ensuring(
          trackGeneration(bridge, GENERATION),
          Effect.sync(() => {
            MutableRef.set(ended, true);
          }),
        ),
      );

      yield* TestClock.adjust(Duration.seconds(189));
      const endedEarly = MutableRef.get(ended);

      yield* TestClock.adjust(Duration.seconds(1));
      const answer = yield* Fiber.join(tracking);

      assert.deepStrictEqual([endedEarly, answer], [false, WidgetAppMessage.FailedTrackGeneration()]);
      assert.deepStrictEqual(MutableRef.get(requests), [POLL, POLL, POLL, POLL, POLL]);
    });
  });

  it.effect('polls again after a poll the host left unanswered for 30 seconds, and answers what the next poll says', () => {
    return Effect.gen(function* () {
      const polls = MutableRef.make(0);

      const { bridge, requests } = recordingBridge({
        callTool: () => {
          if (MutableRef.incrementAndGet(polls) === 1) {
            return Effect.never;
          }

          return Effect.succeed(SAVED_RESULT);
        },
      });

      const tracking = yield* Effect.forkChild(trackGeneration(bridge, GENERATION));

      yield* TestClock.adjust(Duration.seconds(36));
      const answer = yield* Fiber.join(tracking);

      assert.deepStrictEqual(
        answer,
        WidgetAppMessage.SucceededTrackGeneration({
          result: SAVED_RESULT,
        }),
      );
      assert.deepStrictEqual(MutableRef.get(requests), [POLL, POLL]);
    });
  });

  it.effect('ends the tracking after the one poll the tool refused', () => {
    return Effect.gen(function* () {
      const { bridge, requests } = recordingBridge({
        callTool: Function.constant(toolRefused),
      });

      const tracking = yield* Effect.forkChild(trackGeneration(bridge, GENERATION));

      yield* TestClock.adjust(Duration.minutes(5));

      const answer = yield* Fiber.join(tracking);

      assert.deepStrictEqual(answer, WidgetAppMessage.FailedTrackGeneration());
      assert.deepStrictEqual(MutableRef.get(requests), [POLL]);
    });
  });
});
