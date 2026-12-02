import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import type { ConstructedEntry } from '#src/features/config/model/policy-constructor.ts';
import { stopCheck } from '#src/features/session/lib/stop-check.ts';
import { judgeStopCommand } from '#src/features/stop-command/lib/stop-command.ts';
import type { StopCommandOptions } from '#src/features/stop-command/model/stop-command-options.ts';

/**
 * A stop command's rule (`stop-command-constructor.ts`): a stop check of the main agent's stops, keyed by the entry's
 * id.
 */
export const stopCommandRule = (options: StopCommandOptions, { id }: ConstructedEntry): RuleRun => {
  return stopCheck({
    id,
    judge: judgeStopCommand(options, id),
  });
};
