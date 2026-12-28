// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { CHECK_TIMEOUT } from '#src/features/scoped-check/model/check-timeout.ts';
import { heldStopGate, heldStopMatchers } from '#src/features/scoped-check/model/held-subagents.ts';
import { StopCommandOptionsSchema } from '#src/features/stop-command/model/stop-command-options.ts';

/**
 * The constructor `stop-command` (P11): `{ "use": "stop-command", "id": "lint", "options": { "whenChanged":
 * ["apps/**"], "diffBase": ["session-start", { "mergeBase": "origin/main" }], "run": "npx turbo run lint
 * --filter=...[{diff_base}]", "fallbackRun": "npm run lint", "require": { "file": "node_modules/.bin/turbo", "hint":
 * "npm ci" }, "envSetup": "source \"$NVM_DIR/nvm.sh\" && nvm use", "retryOnExit": [130, 143], "output": { "maxLines":
 * 120, "maxLineChars": 300 }, "subagentTypes": ["builder"] } }` (only `run` required) runs a command at turn end,
 * scoped to what changed, and blocks once per state while it fails (`judgeStopCommand`, through
 * `stop-command-rule.ts`); it also holds the subagents of the types `subagentTypes` names at their end. It fails
 * closed, so a check that cannot run blocks the stop with the problem; an entry may open it with `failMode`, and an
 * extending configuration keeps its options as they are.
 */
export const STOP_COMMAND_CONSTRUCTOR = builtInConstructor({
  admits: heldStopGate,
  decide: ({ stopCommandRule }, options, entry) => {
    return stopCommandRule(options, entry);
  },
  failMode: 'closed',
  matchers: heldStopMatchers,
  name: 'stop-command',
  options: StopCommandOptionsSchema,
  rules: () => {
    return import('#src/features/stop-command/lib/stop-command-rule.ts');
  },
  timeout: CHECK_TIMEOUT,
});
