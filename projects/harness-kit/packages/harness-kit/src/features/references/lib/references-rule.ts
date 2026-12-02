import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import type { ConstructedEntry } from '#src/features/config/model/policy-constructor.ts';
import { judgeReferences } from '#src/features/references/lib/references-check.ts';
import type { ReferencesOptions } from '#src/features/references/model/references-options.ts';
import { stopCheck } from '#src/features/session/lib/stop-check.ts';

/**
 * The rule of the references check (P14): a stop check, keyed by the entry's id, that blocks a final reply holding a
 * bare reference (`judgeReferences`).
 */
export const referencesRule = (options: ReferencesOptions, { id }: ConstructedEntry): RuleRun => {
  return stopCheck({
    id,
    judge: judgeReferences(options),
  });
};
