import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Function, Option, pipe, Record, String } from 'effect';

import { stepsOf } from '#src/features/workflows/lib/workflow-jobs.ts';
import type { Workflow } from '#src/features/workflows/model/workflow.ts';

/**
 * The root task that runs the scripts the variable `EVERY` names, and none by itself.
 */
const EVERY_TASK = 'every';

/**
 * A line of a step that is a comment of the shell, which runs nothing.
 */
const COMMENT = /^\s*#/u;

/**
 * The scripts a line runs: those its `EVERY='…'` names for the root task {@link EVERY_TASK}, which `vp run every` waits
 * for, else the one script of its `vp run`, after the flags. A flag that takes a value has it as the next word.
 */
const lineChecks = (line: string): readonly string[] => {
  if (COMMENT.test(line)) {
    return [];
  }

  return pipe(
    line,
    String.match(/\bEVERY=(?<quote>["']?)(?<scripts>[\w: -]+?)\k<quote>;? .*?\bvp run [^;&|]*(?<=\s)every(?![\w:-])/u),
    Option.orElse(() => {
      return pipe(line, String.match(/\bvp run(?: (?:--(?:concurrency-limit|filter|log)|-F) \S+| -\S+)* (?<scripts>\w[\w:-]*)/u));
    }),
    Option.flatMapNullishOr((match) => {
      return match.groups?.scripts;
    }),
    Option.map(String.split(' ')),
    Option.getOrElse(Array.empty<string>),
    Array.filter(String.isNonEmpty),
  );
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
 * The checks of the root `check` script (a command line of `vp run` commands) that no step of the
 * CI workflow runs, each as CI would run it, so that a check added to `npm run check` is not left out of CI. A run of
 * {@link EVERY_TASK} whose scripts cannot be read is always among them, since nothing tells what it covers.
 */
export const checksMissingFromCi = (checkScript: string, ci: Workflow): readonly string[] => {
  const checked = pipe(checkScript, String.split('&&'), Array.flatMap(lineChecks), Array.map(ciTaskFor), Array.dedupe);
  const covered = Array.difference(workflowChecks(ci), [EVERY_TASK]);

  return Array.difference(checked, covered);
};
