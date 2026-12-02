import { Effect } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import type { ConstructedEntry } from '#src/features/config/model/policy-constructor.ts';
import { GitReads } from '#src/features/git/api/git-reads.ts';
import { stopCheck } from '#src/features/session/lib/stop-check.ts';
import { judgeWorkSaved } from '#src/features/work-saved/lib/work-saved.ts';
import type { WorkSavedOptions } from '#src/features/work-saved/model/work-saved.ts';

/**
 * The work-saved Policy's rule (`work-saved-constructor.ts`): a stop check of the main agent's stops, keyed by the
 * entry's id.
 */
export const workSavedRule = (options: WorkSavedOptions, { id }: ConstructedEntry): RuleRun => {
  return stopCheck({
    id,
    judge: (touches) => {
      return judgeWorkSaved(options)(touches).pipe(Effect.provideServiceEffect(GitReads, GitReads.make));
    },
  });
};
