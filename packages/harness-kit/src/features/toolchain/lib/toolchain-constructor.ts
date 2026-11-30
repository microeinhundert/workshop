import { Function } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { SESSION_START_TIMEOUT, sessionStartTimeout } from '#src/features/session/model/session-start-deadline.ts';
import { toolchainLoosenings, ToolchainOptionsSchema, toolchainSettings } from '#src/features/toolchain/model/toolchain-options.ts';

/**
 * The constructor `toolchain` (P2): `{ "use": "toolchain", "id": "toolchain", "options": { "required": [{ "name":
 * "jq", "hint": "brew install jq" }], "pins": [{ "name": "node", "versionCommand": ["node", "-v"], "expectFromFile":
 * ".nvmrc", "match": "major" }] } }`. At a session start it names each required tool missing from `PATH` with its hint
 * and compares each pinned tool's version with its pin; a mismatch is named and recorded for the session, and every
 * prompt of the session is refused while the record stands, since a session start cannot refuse a session. A start on
 * the pinned version clears the record. The override variable (`HARNESS_ALLOW_ENV_SKEW` by default) set at the
 * session's start records nothing and lets prompts through. It fails open; an extending configuration may not drop a
 * required tool or a pin, change a pin or its override variable, or stop a pin blocking.
 */
export const TOOLCHAIN_CONSTRUCTOR = builtInConstructor({
  decide: ({ toolchainRule }, options, entry) => {
    return toolchainRule(options, entry);
  },
  failMode: 'open',
  loosenings: toolchainLoosenings,
  matchers: Function.constant({
    events: ['SessionStart', 'UserPromptSubmit'],
  }),
  name: PolicyConstructorNameSchema.make('toolchain'),
  options: ToolchainOptionsSchema,
  rules: () => {
    return import('#src/features/toolchain/lib/toolchain-rule.ts');
  },
  timeout: SESSION_START_TIMEOUT,
  timeoutOf: (options) => {
    return sessionStartTimeout(toolchainSettings(options).deadline);
  },
});
