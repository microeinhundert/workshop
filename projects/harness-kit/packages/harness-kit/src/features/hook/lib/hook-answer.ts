import { causeProblem } from '@microeinhundert/kit-foundation';
import { Console, Duration, Effect, Function, Match, Option, Predicate } from 'effect';

import { withDebugLog } from '#src/features/hook/lib/debug-log.ts';
import { dispatchHook, dispatchUnreadHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { encodeAnswer } from '#src/features/hook/model/claude-code/hook-answer-codec.ts';
import { decodeHookEnvelope, decodeHookInput, type HookEvent, type HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { HookPolicies } from '#src/features/hook/model/hook-policies.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { HOOK_INPUT_DEADLINE, hookInput } from '#src/shared/lib/hook-input.ts';
import { HookInputInvalid } from '#src/shared/model/hook-failures.ts';

/**
 * The failure with the given message: the hook's payload is unusable.
 */
export const invalidInput = (message: string) => {
  return HookInputInvalid.make({
    message: `The hook could not read its Claude Code payload: ${message}`,
  });
};

/**
 * The text on standard input; each way it can fail has its own message, and each failure is built when it happens,
 * since `Command.run` marks the failure it prints.
 */
export const payloadText = hookInput.pipe(
  Effect.catchTags({
    PlatformError: (cause) => {
      return Effect.fail(invalidInput(`its standard input could not be read (${cause.message})`));
    },
    TimeoutError: () => {
      return Effect.fail(invalidInput(`its standard input was still open after ${Duration.format(HOOK_INPUT_DEADLINE)}`));
    },
  }),
);

/**
 * The event the text is a payload of; fails unless it is JSON with a known `hook_event_name`.
 */
export const payloadEnvelope = (text: string) => {
  return decodeHookEnvelope(text).pipe(
    Effect.catchTag('SchemaError', () => {
      return Effect.fail(invalidInput('its input is not JSON with a known hook_event_name'));
    }),
  );
};

/**
 * Fails unless the text is JSON with a `hook_event_name` that names the given event.
 */
const checkEvent = (text: string, event: HookEvent) => {
  return payloadEnvelope(text).pipe(
    Effect.filterOrFail(
      (envelope) => {
        return envelope.hook_event_name === event;
      },
      (envelope) => {
        return invalidInput(`it was sent for ${envelope.hook_event_name}, but the hook is configured for ${event}`);
      },
    ),
  );
};

/**
 * How long the sweep of a session start may take before it is left for the next start.
 */
const SWEEP_DEADLINE = Duration.seconds(2);

/**
 * Logs how the sweep of a session start ended, at the debug level.
 */
const swept = (outcome: string) => {
  return Effect.logDebug('session_state_swept').pipe(
    Effect.annotateLogs({
      outcome,
    }),
  );
};

/**
 * Whether a hook call is a session start.
 */
const isSessionStart = Predicate.isTagged('SessionStart');

/**
 * Sweeps the session state the hook runs with (`SessionState.sweep`); how many sessions' state it removed, none where
 * the hook runs without one.
 */
const sweepState = Effect.fnUntraced(function* (input: HookInput) {
  const sessionState = yield* Effect.serviceOption(SessionState);

  if (Option.isNone(sessionState)) {
    return 0;
  }

  return yield* sessionState.value.sweep(input);
});

/**
 * At a session start, once its Policies have decided: removes the state of the sessions beside the call's that nothing
 * wrote for two weeks ({@link sweepState}), under {@link SWEEP_DEADLINE}. It is housekeeping, never part of the answer:
 * a sweep that fails, dies or runs out of time is logged at the debug level and dropped. Every other event sweeps
 * nothing.
 */
const sweepAtStart = Effect.fnUntraced(
  function* (input: HookInput) {
    if (!isSessionStart(input)) {
      return;
    }

    const removed = yield* Effect.timeoutOption(sweepState(input), SWEEP_DEADLINE);

    yield* swept(
      Option.match(removed, {
        onNone: () => {
          return `not finished within ${Duration.format(SWEEP_DEADLINE)}`;
        },
        onSome: (count) => {
          return `removed ${count}`;
        },
      }),
    );
  },
  Effect.catch((error) => {
    return swept(causeProblem(error));
  }),
  Effect.catchDefect((defect) => {
    return swept(causeProblem(defect));
  }),
);

/**
 * Reads the payload of the given event, runs the Policies on it and answers Claude Code. A payload of the event that
 * lacks fields the Policies read is answered by the closed Policies alone (`dispatchUnreadHook`).
 */
const answer = Effect.fn('answer')(function* (event: HookEvent) {
  const text = yield* payloadText;
  yield* checkEvent(text, event);
  const { policies } = yield* HookPolicies;

  const verdict = yield* decodeHookInput(text).pipe(
    Effect.matchEffect({
      onFailure: (failure) => {
        return dispatchUnreadHook(policies, event, failure.message);
      },
      onSuccess: (input) => {
        return dispatchHook(policies, input).pipe(
          Effect.tap(() => {
            return sweepAtStart(input);
          }),
          withDebugLog(input),
        );
      },
    }),
  );

  const printed = yield* encodeAnswer(event, verdict);
  yield* Option.match(printed, {
    onNone: Function.constant(Effect.void),
    onSome: Console.log,
  });
});

/**
 * Prints why the hook could not answer a session start, from the failure or defect that stopped it, as a notice in
 * the session's context.
 */
const sessionStartNotice = (cause: unknown) => {
  return Console.log(`harness-kit could not check the session start: ${causeProblem(cause)}`);
};

/**
 * Answers Claude Code's call of the hook configured for the given event: prints the answer of its Policies, or fails
 * with `HookRefused` to refuse the call, and with `HookInputInvalid` when the payload cannot be read or was sent for
 * another event; both block. A session start never blocks: whatever stops it, a defect included, becomes a notice.
 */
export const answerHook = (event: HookEvent) => {
  return Match.value(event).pipe(
    Match.when('SessionStart', () => {
      return answer(event).pipe(Effect.catch(sessionStartNotice), Effect.catchDefect(sessionStartNotice));
    }),
    Match.whenOr('PostToolUse', 'PreToolUse', 'Stop', 'SubagentStop', 'UserPromptSubmit', answer),
    Match.exhaustive,
  );
};
