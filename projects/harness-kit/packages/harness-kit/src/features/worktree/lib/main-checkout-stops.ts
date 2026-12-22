import { engineLimit } from '@microeinhundert/harness-kit-shell-syntax';
import { causeProblem } from '@microeinhundert/kit-foundation';
import { Effect, Option } from 'effect';

import { noteUnanswered, type Placing } from '#src/features/worktree/lib/main-checkout-places.ts';
import { LineReadFailed, LineTooDeep } from '#src/features/worktree/model/main-checkout-failures.ts';
import type { LineReading } from '#src/shared/model/screened-commands.ts';

/**
 * The failure of a reading that stopped on a defect of the parser, named by the problem.
 */
export const readFailed = (problem: string, cause: unknown = problem) => {
  return LineReadFailed.make({
    cause,
    message: `The parser stopped on ${problem}`,
    problem,
  });
};

/**
 * Why a reading stopped, from what was thrown: a limit of the engine the line exceeds, or a defect of the parser.
 */
export const readingStopped = (cause: unknown) => {
  return Option.match(engineLimit(cause), {
    onNone: () => {
      return readFailed(causeProblem(cause), cause);
    },
    onSome: (problem) => {
      return LineTooDeep.make({
        message: `The line exceeds what the engine holds: ${problem}`,
        problem,
      });
    },
  });
};

/**
 * Where a reading stopped: which one, and while it was parsed or walked.
 */
interface StoppedAt {
  readonly during: 'parsing' | 'walking';
  readonly reading: LineReading;
}

/**
 * Notes a defect a reading stopped on, in the debug log and as what keeps the Policy from answering for the line, so
 * that the readings after it are judged all the same.
 */
export const noteStopped = (failure: LineReadFailed, { during, reading }: StoppedAt, placing: Placing) => {
  return Effect.logDebug('main_checkout_reading_stopped').pipe(
    Effect.annotateLogs({
      during,
      problem: failure.problem,
      reading: reading.name,
    }),
    Effect.andThen(noteUnanswered(placing, failure)),
  );
};
