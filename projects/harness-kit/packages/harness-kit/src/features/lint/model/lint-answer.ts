import { Array, Option, pipe, String, Struct } from 'effect';

import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import type { PolicyId } from '#src/features/hook/model/policy.ts';
import { linterName, type LintProblem } from '#src/features/lint/model/lint-problem.ts';
import type { LinterAnswer } from '#src/features/lint/model/linter-record.ts';
import type { Linter } from '#src/features/lint/model/linter.ts';
import { fullOutputText } from '#src/features/scoped-check/model/output-limit.ts';
import { MAX_BLOCKS } from '#src/features/session/model/stop-blocks.ts';
import { shownName } from '#src/shared/model/printed-text.ts';

/**
 * A linter that objects at a stop, with what that does to the stop.
 */
export interface ObjectingLinter {
  readonly answer: LinterAnswer;
  readonly linter: Linter;
  readonly problems: readonly [LintProblem, ...LintProblem[]];
}

/**
 * The problems of the given linters, in the order the linters ran.
 */
const problemsOf = (linters: readonly ObjectingLinter[]) => {
  return Array.flatMap(linters, Struct.get('problems'));
};

/**
 * What the log keeps of the linters' problems, each run's command and output; none where no run left an output.
 */
export const loggedOutput = (linters: readonly ObjectingLinter[]) => {
  return pipe(problemsOf(linters), Array.map(Struct.get('output')), Array.getSomes, Option.liftPredicate(Array.isReadonlyArrayNonEmpty), Option.map(Array.join('\n')));
};

/**
 * What the agent reads of the linters' problems: each one's report, then where their full output is, unless no run
 * left an output.
 */
const reportsOf = (linters: readonly ObjectingLinter[], log: string) => {
  const problems = problemsOf(linters);

  const place = Option.map(loggedOutput(linters), () => {
    return fullOutputText(Array.some(problems, Struct.get('shortened')), log);
  });

  return {
    place: Option.toArray(place),
    reports: Array.map(problems, Struct.get('report')),
  };
};

/**
 * A step that clears problems, as a message says it.
 */
interface ClearingStep extends Pick<LintProblem, 'step'> {
  readonly text: string;
}

/**
 * The steps that clear problems, in the order the agent takes them.
 */
const STEPS: readonly ClearingStep[] = [
  {
    step: 'fix',
    text: 'fix these issues',
  },
  {
    step: 'run',
    text: 'make every linter run',
  },
  {
    step: 'finish',
    text: 'run by hand the linters that did not finish',
  },
];

/**
 * What clears the problems, as the start of a sentence: each step one of them takes, once.
 */
const stepsText = (problems: readonly LintProblem[]) => {
  const taken = Array.map(problems, Struct.get('step'));

  const steps = Array.filter(STEPS, ({ step }) => {
    return Array.contains(taken, step);
  });

  return pipe(steps, Array.map(Struct.get('text')), Array.join(' and '), String.capitalize);
};

/**
 * What a block says of a linter that was let through and still fails.
 */
const letThroughText = ({ linter }: ObjectingLinter) => {
  return `${linterName(linter)} still fails too; it blocked the stop ${MAX_BLOCKS} times in a row, so it no longer holds the turn until it has passed once.`;
};

/**
 * What the note says of a linter that is let through from now on.
 */
const givenUpText = (id: PolicyId) => {
  return ({ linter }: ObjectingLinter) => {
    return `The stop check ${id} blocked the stop ${MAX_BLOCKS} times in a row for ${linterName(linter)}, which still fails, so it no longer holds the turn for that linter. It holds it again once the linter has passed; until then CI is where it runs.`;
  };
};

/**
 * The Policy whose linters are answered for, the folder they ran in and the log of their full output.
 */
interface LintedPlace {
  readonly id: PolicyId;
  readonly log: string;
  readonly root: string;
}

/**
 * The linters that answer the stop in one of the given ways.
 */
const answering = (linters: readonly ObjectingLinter[], ...answers: readonly ObjectingLinter['answer'][]) => {
  return Array.filter(linters, ({ answer }) => {
    return Array.contains(answers, answer);
  });
};

/**
 * The block of a stop: the report of every linter that still holds the turn, and the name of each that was let
 * through.
 */
const blockOf = ({ log, root }: LintedPlace, linters: readonly ObjectingLinter[]) => {
  const holding = answering(linters, 'blocks', 'repeats', 'notes');
  const { place, reports } = reportsOf(holding, log);

  return DecisionSchema.cases.BlockStop.make({
    fix: `${stepsText(problemsOf(holding))} in ${shownName(root)}, then end the turn again, which lints the changed files again.`,
    reason: Array.join([...reports, ...Array.map(answering(linters, 'gives-up', 'lets-go'), letThroughText), ...place], '\n\n'),
  });
};

/**
 * The one answer to everything the linters of a stop object to in a folder: a block where one of them blocks it, else
 * a note with what the linters report that are let through from now on or hold no turn (`notes`), else nothing.
 */
export const lintAnswer = (place: LintedPlace, linters: readonly ObjectingLinter[]): Decision => {
  if (Array.isReadonlyArrayNonEmpty(answering(linters, 'blocks'))) {
    return blockOf(place, linters);
  }

  const noted = answering(linters, 'gives-up', 'notes');

  if (!Array.isReadonlyArrayNonEmpty(noted)) {
    return DecisionSchema.cases.Allow.make({});
  }

  const { place: output, reports } = reportsOf(noted, place.log);

  return DecisionSchema.cases.Context.make({
    text: Array.join([...Array.map(answering(linters, 'gives-up'), givenUpText(place.id)), ...reports, ...output], '\n\n'),
  });
};
