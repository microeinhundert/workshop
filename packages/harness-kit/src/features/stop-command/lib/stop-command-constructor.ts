import { Duration } from 'effect';

import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor, type PolicyRule } from '#src/features/config/model/policy-constructor.ts';
import type { PolicyId } from '#src/features/hook/model/policy.ts';
import { stopCheck } from '#src/features/session/lib/stop-check.ts';
import { judgeStopCommand } from '#src/features/stop-command/lib/stop-command.ts';
import { type StopCommandOptions, StopCommandOptionsSchema } from '#src/features/stop-command/model/stop-command-options.ts';

/**
 * How long a stop command may take by default, below Claude Code's ten minutes for a hook; an entry's `timeoutMillis`
 * changes it.
 */
const STOP_COMMAND_TIMEOUT = Duration.minutes(5);

/**
 * A stop command's rule: a stop check of the main agent's stops, keyed by the entry's id.
 */
const stopCommandRule = (options: StopCommandOptions, id: PolicyId): PolicyRule => {
  return {
    events: ['Stop'],
    run: stopCheck({
      id,
      judge: judgeStopCommand(options, id),
    }),
  };
};

/**
 * The constructor `stop-command` (P11): `{ "use": "stop-command", "id": "lint", "options": { "whenChanged": ["apps/**"],
 * "diffBase": ["session-start", { "mergeBase": "origin/main" }], "run": "npx turbo run lint --filter=...[{diff_base}]",
 * "fallbackRun": "npm run lint", "require": { "file": "node_modules/.bin/turbo", "hint": "npm ci" }, "envSetup":
 * "source \"$NVM_DIR/nvm.sh\" && nvm use", "retryOnExit": [130, 143], "output": { "maxLines": 120, "maxLineChars": 300,
 * "dedupe": "tsc" } } }` (only `run` required) runs a command at turn end, scoped to what changed, and blocks once per
 * state while it fails (`judgeStopCommand`). It fails closed, so a check that cannot run blocks the stop with the
 * problem; an entry may open it with `failMode`, and an extending configuration keeps its options as they are.
 */
export const STOP_COMMAND_CONSTRUCTOR = policyConstructor({
  failMode: 'closed',
  make: stopCommandRule,
  name: PolicyConstructorNameSchema.make('stop-command'),
  options: StopCommandOptionsSchema,
  timeout: STOP_COMMAND_TIMEOUT,
});
