import { Array, DateTime, Option, Order, pipe, Predicate, Record, Result } from 'effect';

import type { CheckRun } from '#src/shared/model/github-records.ts';

/**
 * What the merge gate is decided from: whether the pull request is open and not a draft, the names of the checks it
 * requires and every check run of its head commit.
 */
export interface GateFacts {
  readonly draft: boolean;
  readonly required: readonly string[];
  readonly runs: readonly CheckRun[];
  readonly state: string;
}

/**
 * The conclusions of a completed run that let a merge through.
 */
const PASSING_CONCLUSIONS: readonly string[] = ['success', 'skipped', 'neutral'];

/**
 * The runs by when they started, the earliest first; a run that has not started comes last, as the newest.
 */
const byStart = Order.combine(
  Order.mapInput(Order.Boolean, (run: CheckRun) => {
    return Predicate.isNull(run.started_at);
  }),
  Order.mapInput(Option.makeOrder(DateTime.Order), (run: CheckRun) => {
    return Option.fromNullishOr(run.started_at);
  }),
);

/**
 * The most recently started run of each name, in the order of the names; of runs that started at the same time the
 * one GitHub listed last.
 */
const latestPerName = (runs: readonly CheckRun[]) => {
  return pipe(
    runs,
    Array.sort(byStart),
    Array.groupBy((run) => {
      return run.name;
    }),
    Record.map((group) => {
      return Array.lastNonEmpty(group);
    }),
    Record.values,
    Array.sortWith((run) => {
      return run.name;
    }, Order.String),
  );
};

/**
 * Why a run does not let a merge through, nothing where it does.
 */
const runReasons = (run: CheckRun) => {
  if (run.status !== 'completed') {
    return [`Check "${run.name}" is ${run.status}, not completed.`];
  }

  if (Predicate.isNotNull(run.conclusion) && Array.contains(PASSING_CONCLUSIONS, run.conclusion)) {
    return [];
  }

  return [`Check "${run.name}" ended with ${run.conclusion ?? 'no conclusion'}.`];
};

/**
 * The reasons a pull request is not open for a merge: closed or merged, or a draft.
 */
const pullRequestReasons = (facts: GateFacts) => {
  const notOpen = Array.filterMap([facts.state], (state) => {
    if (state !== 'open') {
      return Result.succeed(`The pull request is ${state}, not open.`);
    }

    return Result.failVoid;
  });

  const draft = Array.filterMap([facts.draft], (isDraft) => {
    if (isDraft) {
      return Result.succeed('The pull request is a draft.');
    }

    return Result.failVoid;
  });

  return [...notOpen, ...draft];
};

/**
 * The reasons the agent may not merge the pull request, none where it may: it is open and not a draft, every required
 * check has run on the head commit, and the latest run of every check of the commit, required or not, is completed
 * with the conclusion `success`, `skipped` or `neutral`.
 */
export const mergeGateReasons = (facts: GateFacts): readonly string[] => {
  const latest = latestPerName(facts.runs);

  const missing = Array.filterMap(facts.required, (name) => {
    if (
      Array.some(latest, (run) => {
        return run.name === name;
      })
    ) {
      return Result.failVoid;
    }

    return Result.succeed(`Required check "${name}" has not run on the head commit.`);
  });

  return [...pullRequestReasons(facts), ...missing, ...Array.flatMap(latest, runReasons)];
};
