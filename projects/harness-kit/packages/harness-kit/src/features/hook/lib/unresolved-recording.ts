import { causeProblem } from '@microeinhundert/kit-foundation';
import { Array, DateTime, Duration, Effect, Option } from 'effect';

import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type DecidedBy, handledDecisions, type UnresolvedEntry, unresolvedEntry, type UnresolvedHandling, type UnresolvedMode } from '#src/features/hook/model/unresolved-commands.ts';
import { mergeDecisions, type Verdict } from '#src/features/hook/model/verdict.ts';

/**
 * The Verdict of the Policies' outcomes, merged in their order after the mode has dealt with the guards' questions
 * about what they could not resolve.
 */
export const handledVerdict = (mode: UnresolvedMode, outcomes: readonly DecidedBy[]) => {
  return mergeDecisions(
    handledDecisions(
      mode,
      Array.map(outcomes, (outcome) => {
        return outcome.decision;
      }),
    ),
  );
};

/**
 * A hook call as it was answered: its handling, the call, what each Policy decided and the Verdict.
 */
interface AnsweredCall {
  readonly handling: UnresolvedHandling;
  readonly input: HookInput;
  readonly outcomes: readonly DecidedBy[];
  readonly verdict: Verdict;
}

/**
 * How long recording a log entry may take before the hook gives it up and answers, so a stalled file system cannot
 * outlast Claude Code's own time limit for the hook and lose its answer.
 */
export const RECORDING_DEADLINE = Duration.seconds(2);

/**
 * Records one entry with the handling's recorder, giving the write up once it outlasts `RECORDING_DEADLINE`; a write
 * that stalls or dies is logged and changes nothing.
 */
const recordWithin = Effect.fnUntraced(
  function* (handling: UnresolvedHandling, entry: UnresolvedEntry) {
    const finished = yield* handling.record(entry).pipe(Effect.timeoutOption(RECORDING_DEADLINE));

    if (Option.isNone(finished)) {
      yield* Effect.logWarning('unresolved_log_failed').pipe(
        Effect.annotateLogs({
          problem: `the write did not finish within ${Duration.format(RECORDING_DEADLINE)}`,
        }),
      );
    }
  },
  Effect.catchDefect((defect) => {
    return Effect.logWarning('unresolved_log_failed').pipe(
      Effect.annotateLogs({
        problem: causeProblem(defect),
      }),
    );
  }),
);

/**
 * Records the log entry of a hook call, if it has one; a recording that dies or stalls is logged and changes nothing.
 */
export const recordEntry = Effect.fnUntraced(function* ({ handling, input, outcomes, verdict }: AnsweredCall) {
  const now = yield* DateTime.now;

  const entry = unresolvedEntry({
    input,
    mode: handling.mode,
    outcomes,
    time: DateTime.formatIso(now),
    verdict,
  });

  if (Option.isNone(entry)) {
    return;
  }

  yield* recordWithin(handling, entry.value);
});
