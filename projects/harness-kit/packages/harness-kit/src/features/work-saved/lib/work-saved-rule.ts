import { Effect } from 'effect';

import type { RuleRun, RuleRunWith } from '#src/features/config/lib/built-in-constructor.ts';
import type { ConstructedEntry } from '#src/features/config/model/policy-constructor.ts';
import { GitReads } from '#src/features/git/api/git-reads.ts';
import { stopCheck } from '#src/features/session/lib/stop-check.ts';
import { judgeWorkSaved } from '#src/features/work-saved/lib/work-saved.ts';
import type { WorkSavedOptions } from '#src/features/work-saved/model/work-saved-options.ts';

/**
 * The work-saved Policy's rule (`work-saved-constructor.ts`), leaving the `GitReads` it asks to its context: a stop
 * check of the main agent's stops, keyed by the entry's id.
 */
export const workSavedRuleWith = (options: WorkSavedOptions, { id }: ConstructedEntry): RuleRunWith<GitReads> => {
  return stopCheck({
    id,
    judge: judgeWorkSaved(options),
  });
};

/**
 * The work-saved Policy's rule ({@link workSavedRuleWith}), on the git
 * reads of the process spawner and file system the Policies are given.
 */
export const workSavedRule = (options: WorkSavedOptions, entry: ConstructedEntry): RuleRun => {
  const run = workSavedRuleWith(options, entry);

  return (input) => {
    return run(input).pipe(Effect.provideServiceEffect(GitReads, GitReads.make));
  };
};
