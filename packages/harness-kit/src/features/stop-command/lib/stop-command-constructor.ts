import { Duration, Function } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { StopCommandOptionsSchema } from '#src/features/stop-command/model/stop-command-options.ts';

/**
 * How long a stop command may take by default, below Claude Code's ten minutes for a hook; an entry's `timeoutMillis`
 * changes it.
 */
const STOP_COMMAND_TIMEOUT = Duration.minutes(5);

/**
 * The constructor `stop-command` (P11): `{ "use": "stop-command", "id": "lint", "options": { "whenChanged": ["apps/**"],
 * "diffBase": ["session-start", { "mergeBase": "origin/main" }], "run": "npx turbo run lint --filter=...[{diff_base}]",
 * "fallbackRun": "npm run lint", "require": { "file": "node_modules/.bin/turbo", "hint": "npm ci" }, "envSetup":
 * "source \"$NVM_DIR/nvm.sh\" && nvm use", "retryOnExit": [130, 143], "output": { "maxLines": 120, "maxLineChars": 300,
 * "dedupe": "tsc" } } }` (only `run` required) runs a command at turn end, scoped to what changed, and blocks once per
 * state while it fails (`judgeStopCommand`, through `stop-command-rule.ts`). It fails closed, so a check that cannot run
 * blocks the stop with the problem; an entry may open it with `failMode`, and an extending configuration keeps its
 * options as they are.
 */
export const STOP_COMMAND_CONSTRUCTOR = builtInConstructor({
  decide: ({ stopCommandRule }, options, entry) => {
    return stopCommandRule(options, entry);
  },
  failMode: 'closed',
  matchers: Function.constant({
    events: ['Stop'],
  }),
  name: PolicyConstructorNameSchema.make('stop-command'),
  options: StopCommandOptionsSchema,
  rules: () => {
    return import('#src/features/stop-command/lib/stop-command-rule.ts');
  },
  timeout: STOP_COMMAND_TIMEOUT,
});
