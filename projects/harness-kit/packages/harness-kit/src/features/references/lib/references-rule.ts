import { Array, Effect, Function } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import type { ConstructedEntry } from '#src/features/config/model/policy-constructor.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { judgeReferences } from '#src/features/references/lib/references-check.ts';
import type { ReferencesOptions } from '#src/features/references/model/references-options.ts';
import { scopedStopCheck } from '#src/features/session/lib/stop-check.ts';
import { statusFiles } from '#src/features/stop-command/api/change-scope.ts';

/**
 * Whether `git status` shows a changed file in the folder the Policy works in.
 */
const workingCopyChanged = Effect.gen(function* () {
  const { root } = yield* PolicyRoot;
  const files = yield* statusFiles(root);

  return Array.isReadonlyArrayNonEmpty(files);
});

/**
 * The rule of the references check (P14): a stop check, keyed by the entry's id, that blocks a final reply holding a
 * bare reference (`judgeReferences`). Its `when` option runs it in a session with no Touch, which a reply-only session
 * is.
 */
export const referencesRule = (options: ReferencesOptions, { id }: ConstructedEntry): RuleRun => {
  return scopedStopCheck({
    changed: Function.constant(workingCopyChanged),
    id,
    judge: judgeReferences(options),
    when: options.when ?? 'touched',
  });
};
