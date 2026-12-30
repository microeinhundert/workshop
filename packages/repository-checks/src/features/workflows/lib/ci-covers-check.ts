import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Function, Option, pipe, Record, String } from 'effect';

import { stepsOf } from '#src/features/workflows/lib/workflow-jobs.ts';
import type { Workflow } from '#src/features/workflows/model/workflow.ts';

/**
 * The tasks a line's `turbo run` command names: the words after `turbo run`, up to its first flag or expression.
 */
const turboTasks = (line: string): readonly string[] => {
  return pipe(
    line,
    String.match(/turbo run (?<tasks>\w[\w:-]*(?: \w[\w:-]*)*)/u),
    Option.flatMapNullishOr((match) => {
      return match.groups?.tasks;
    }),
    Option.map(String.split(' ')),
    Option.getOrElse(Array.empty<string>),
  );
};

/**
 * The checks a line runs: the tasks of its `turbo run` and `boundaries` for its `turbo boundaries`.
 */
const lineChecks = (line: string): readonly string[] => {
  const boundaries = pipe(line, String.match(/\bturbo boundaries\b/u), Option.as('boundaries'), Option.toArray);

  return [...turboTasks(line), ...boundaries];
};

/**
 * The checks every step of a workflow runs, from its `run:` lines.
 */
const workflowChecks = (workflow: Workflow): readonly string[] => {
  return Array.flatMap(Record.values(workflow.jobs), (job) => {
    return Array.flatMap(stepsOf(job), (step) => {
      return Array.flatMap(String.split(step.run ?? '', '\n'), lineChecks);
    });
  });
};

/**
 * The tasks of the root `check` script that CI runs in another form: its test shards run `test:coverage`, which runs
 * every suite `test` does, with the coverage its merge job checks.
 */
const COVERED_BY = LookupTable.make({
  test: 'test:coverage',
});

/**
 * The task CI runs for a task of the root `check` script: the task itself, or the one {@link COVERED_BY} names.
 */
const ciTaskFor = (task: string) => {
  return Option.getOrElse(COVERED_BY.lookup(task), Function.constant(task));
};

/**
 * The checks of the root `check` script (a command line of `turbo run` and `turbo boundaries` commands) that no step
 * of the CI workflow runs, each as CI would run it, so that a check added to `npm run check` is not left out of CI.
 */
export const checksMissingFromCi = (checkScript: string, ci: Workflow): readonly string[] => {
  const checked = pipe(checkScript, String.split('&&'), Array.flatMap(lineChecks), Array.map(ciTaskFor), Array.dedupe);

  return Array.difference(checked, workflowChecks(ci));
};
