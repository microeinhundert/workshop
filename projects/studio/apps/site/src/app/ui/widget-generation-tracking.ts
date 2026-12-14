import { Console, Duration, Effect, Schedule, Schema } from 'effect';

import { WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { PollRequestSchema } from '#src/features/generations/model/generation-views.ts';
import { MAX_POLL_WAIT } from '#src/features/generations/model/polling-policy.ts';
import type { McpAppsBridgePort } from '#src/shared/client/mcp-apps/mcp-apps-bridge-port.ts';
import { HostRequestFailed } from '#src/shared/client/mcp-apps/mcp-apps-failures.ts';
import { requestUnwritable } from '#src/shared/client/mcp-apps/mcp-apps-unwritable-request.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';

/**
 * The tool that polls a submitted generation, which never submits or charges.
 */
export const POLL_TOOL = 'compose_poll';

/**
 * The pause before each poll, so a poll the Studio answers at once is not repeated without a break.
 */
const POLL_PAUSE = Duration.seconds(2);

/**
 * How long the widget waits on the host's answer to one poll: the 20 seconds the Studio may hold a poll by design
 * (`MAX_POLL_WAIT`) and 10 more for the way there and back, so only a host that lost the poll runs it out. A poll only
 * reads, so giving up on it loses nothing. With the pauses and the retries (`POLL_RETRIES`), a host that answers no
 * poll ends the tracking 190 seconds after it began: five polls of 2 seconds of pause and 30 of waiting each, and 2, 4,
 * 8 and 16 seconds between them.
 */
export const POLL_TIMEOUT = Duration.sum(MAX_POLL_WAIT, Duration.seconds(10));

/**
 * What the console is told when the host did not answer a poll in time.
 */
const UNANSWERED_POLL = 'ChatGPT did not answer the poll in time.';

/**
 * Fails a poll the host did not answer in time as a failure of the host itself, which the same poll may not meet
 * again.
 */
const pollUnanswered = () => {
  return Effect.fail(
    HostRequestFailed.make({
      message: UNANSWERED_POLL,
      retryable: true,
    }),
  );
};

/**
 * How a poll the host itself failed is tried again: after a pause that doubles from the poll's own, four more times. A
 * poll the tool refused is not, since it would be refused again.
 */
const POLL_RETRIES = {
  schedule: Schedule.exponential(POLL_PAUSE),
  times: 4,
  while: (failure: HostRequestFailed) => {
    return failure.retryable === true;
  },
};

/**
 * Encodes a poll of a generation as the tool reads it.
 */
const encodePoll = Schema.encodeEffect(PollRequestSchema);

/**
 * Polls a generation once through the host, after the pause, and answers the tool result of where it stands; a host
 * that does not answer within {@link POLL_TIMEOUT} fails the poll ({@link pollUnanswered}), and the answer it sends
 * afterwards is dropped.
 */
const pollOnce = Effect.fnUntraced(function* (bridge: McpAppsBridgePort, generation: GenerationRef) {
  const poll = encodePoll({
    ...generation,
    waitSeconds: Duration.toSeconds(MAX_POLL_WAIT),
  });

  const request = yield* Effect.mapError(poll, requestUnwritable);

  yield* Effect.sleep(POLL_PAUSE);

  const answer = bridge.callTool({
    arguments: request,
    name: POLL_TOOL,
  });

  return yield* Effect.timeoutOrElse(answer, {
    duration: POLL_TIMEOUT,
    orElse: pollUnanswered,
  });
});

/**
 * Polls the generation a result card tracks and answers where it stands, as the tool result whose card the widget shows
 * next; a poll the host fails is tried again (`POLL_RETRIES`), and one that keeps failing, or that the tool refuses,
 * ends the tracking with a warning in the console. It only reads: nothing is submitted or charged.
 */
export const trackGeneration = Effect.fnUntraced(
  function* (bridge: McpAppsBridgePort, generation: GenerationRef) {
    const result = yield* Effect.retry(pollOnce(bridge, generation), POLL_RETRIES);

    return WidgetAppMessage.SucceededTrackGeneration({
      result,
    });
  },
  Effect.catchTag('HostRequestFailed', ({ message }) => {
    return Effect.as(Console.warn(`The generation is no longer tracked: ${message}`), WidgetAppMessage.FailedTrackGeneration());
  }),
);
