import { Array, Function, Option, pipe, Result, String, Tuple } from 'effect';

import { jobLabel, jobsOf, type NamedJob, stepsOf } from '#src/features/workflows/lib/workflow-jobs.ts';
import type { NamedWorkflow, WorkflowStep } from '#src/features/workflows/model/workflow.ts';

/**
 * The cache steps of a kind (`actions/cache/restore` or `actions/cache/save`) of every job, each with its job.
 */
const cacheSteps = (workflows: readonly NamedWorkflow[], action: 'restore' | 'save'): readonly (readonly [NamedJob, WorkflowStep])[] => {
  return Array.flatMap(jobsOf(workflows), (named) => {
    return Array.filterMap(stepsOf(named.job), (step) => {
      if (!pipe(step.uses ?? '', String.startsWith(`actions/cache/${action}@`))) {
        return Result.failVoid;
      }

      return Result.succeed(Tuple.make(named, step));
    });
  });
};

/**
 * The text of a cache step's input, when it has one.
 */
const textInput = (step: WorkflowStep, input: 'key' | 'restore-keys'): Option.Option<string> => {
  return pipe(
    Option.fromNullishOr(step.with),
    Option.flatMapNullishOr((inputs) => {
      return inputs[input];
    }),
  );
};

/**
 * The keys of a `restore-keys:` input, one prefix per line.
 */
const restorePrefixes = (step: WorkflowStep): readonly string[] => {
  const lines = pipe(textInput(step, 'restore-keys'), Option.map(String.split('\n')), Option.getOrElse(Array.empty<string>));

  return Array.filterMap(lines, (line) => {
    return Result.liftPredicate(String.trim(line), String.isNonEmpty, Function.constVoid);
  });
};

/**
 * Every key a restore step of the workflows asks for that no save step of any workflow writes, each as
 * `<file> <job> key: <key>` or `<file> <job> restore-keys: <prefix>`: a `key:` restores only the same key, a
 * `restore-keys:` line any key it is a prefix of. A restore that nothing saves always misses, silently.
 */
export const unsavedCacheKeys = (workflows: readonly NamedWorkflow[]): readonly string[] => {
  const saved = Array.flatMap(cacheSteps(workflows, 'save'), ([, step]) => {
    return Option.toArray(textInput(step, 'key'));
  });

  return Array.flatMap(cacheSteps(workflows, 'restore'), ([named, step]) => {
    const exact = pipe(
      textInput(step, 'key'),
      Option.filter((key) => {
        return !Array.contains(saved, key);
      }),
      Option.map((key) => {
        return `${jobLabel(named)} key: ${key}`;
      }),
      Option.toArray,
    );

    const prefixes = Array.filterMap(restorePrefixes(step), (prefix) => {
      if (Array.some(saved, String.startsWith(prefix))) {
        return Result.failVoid;
      }

      return Result.succeed(`${jobLabel(named)} restore-keys: ${prefix}`);
    });

    return [...exact, ...prefixes];
  });
};
