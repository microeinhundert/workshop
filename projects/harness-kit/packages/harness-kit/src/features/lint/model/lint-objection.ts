import { Array, Option, pipe, String, Struct } from 'effect';

import type { LintProblem } from '#src/features/lint/model/lint-problem.ts';
import { fullOutputText } from '#src/features/scoped-check/model/output-limit.ts';
import type { Objection } from '#src/features/session/lib/stop-check.ts';
import { shownName } from '#src/shared/model/printed-text.ts';

/**
 * What the log keeps of the problems, each run's command and output; none where no run left an output.
 */
export const loggedOutput = (problems: readonly LintProblem[]) => {
  return pipe(problems, Array.map(Struct.get('output')), Array.getSomes, Option.liftPredicate(Array.isReadonlyArrayNonEmpty), Option.map(Array.join('\n')));
};

/**
 * Where the full output is; none where no run left an output.
 */
const outputPlace = (problems: readonly LintProblem[], log: string) => {
  return pipe(
    loggedOutput(problems),
    Option.map(() => {
      return fullOutputText(Array.some(problems, Struct.get('shortened')), log);
    }),
  );
};

/**
 * What clears the problems, as the start of a sentence: fixing what the linters found, making every linter run, or
 * both.
 */
const stepsText = (problems: readonly LintProblem[]) => {
  const steps = Array.map(problems, Struct.get('step'));

  const texts = [...(Array.contains(steps, 'fix') ? ['fix these issues'] : []), ...(Array.contains(steps, 'run') ? ['make every linter run'] : [])];

  return String.capitalize(Array.join(texts, ' and '));
};

/**
 * The one objection to everything the linters of a stop object to in a folder: each problem's report in the order the
 * linters ran, then where their full output is. It blocks once for the state of all of them.
 */
export const lintObjection = (root: string, problems: readonly [LintProblem, ...LintProblem[]], log: string): Objection => {
  return {
    fix: `${stepsText(problems)} in ${shownName(root)}, then end the turn again, which lints the changed files again.`,
    reason: Array.join([...Array.map(problems, Struct.get('report')), ...Option.toArray(outputPlace(problems, log))], '\n\n'),
    state: Array.join(Array.map(problems, Struct.get('state')), '\n'),
  };
};
