import { Effect } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import type { ConstructedEntry } from '#src/features/config/model/policy-constructor.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { statusFiles } from '#src/features/scoped-check/api/change-scope.ts';
import { inStoppingCheckout } from '#src/features/scoped-check/lib/stopping-checkout.ts';
import { scopedStopCheck } from '#src/features/session/lib/stop-check.ts';
import { judgeStopCommand } from '#src/features/stop-command/lib/stop-command.ts';
import { coversAny } from '#src/features/stop-command/model/covered-files.ts';
import type { StopCommandOptions } from '#src/features/stop-command/model/stop-command-options.ts';

/**
 * Whether `git status` shows a changed file the options cover (any, without `whenChanged`) in the folder the Policy
 * works in.
 */
const coveredStatus = Effect.fnUntraced(function* (options: StopCommandOptions) {
  const { root } = yield* PolicyRoot;
  const files = yield* statusFiles(root);

  return coversAny(options, files);
});

/**
 * A stop command's rule (`stop-command-constructor.ts`): a stop check, keyed by the entry's id, that judges a subagent
 * in the working copy it ends in. Its `when` option runs it in a session with no Touch.
 */
export const stopCommandRule = (options: StopCommandOptions, entry: ConstructedEntry): RuleRun => {
  return inStoppingCheckout(
    scopedStopCheck({
      changed: () => {
        return coveredStatus(options);
      },
      id: entry.id,
      judge: judgeStopCommand(options, entry),
      when: options.when,
    }),
  );
};
