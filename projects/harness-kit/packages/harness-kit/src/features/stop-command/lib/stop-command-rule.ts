import { Array, Effect, Predicate } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import type { ConstructedEntry } from '#src/features/config/model/policy-constructor.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { scopedStopCheck } from '#src/features/session/lib/stop-check.ts';
import { statusFiles } from '#src/features/stop-command/api/change-scope.ts';
import { judgeStopCommand } from '#src/features/stop-command/lib/stop-command.ts';
import type { StopCommandOptions } from '#src/features/stop-command/model/stop-command-options.ts';
import { matchesAnyGlob } from '#src/shared/model/glob-match.ts';

/**
 * Whether `git status` shows a changed file the options cover (any, without `whenChanged`) in the folder the Policy
 * works in.
 */
const coveredStatus = Effect.fnUntraced(function* (options: StopCommandOptions) {
  const { root } = yield* PolicyRoot;
  const files = yield* statusFiles(root);
  const covered = Predicate.isUndefined(options.whenChanged) ? files : Array.filter(files, matchesAnyGlob(options.whenChanged));

  return Array.isReadonlyArrayNonEmpty(covered);
});

/**
 * A stop command's rule (`stop-command-constructor.ts`): a stop check of the main agent's stops, keyed by the entry's
 * id. Its `when` option runs it in a session with no Touch.
 */
export const stopCommandRule = (options: StopCommandOptions, { id }: ConstructedEntry): RuleRun => {
  return scopedStopCheck({
    changed: () => {
      return coveredStatus(options);
    },
    id,
    judge: judgeStopCommand(options, id),
    when: options.when ?? 'touched',
  });
};
