import { Array, Effect } from 'effect';

import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { type ConstructedEntry, policyConstructor, type PolicyRule } from '#src/features/config/model/policy-constructor.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import type { PolicyId } from '#src/features/hook/model/policy.ts';
import { sessionStartRule } from '#src/features/session/lib/session-start-check.ts';
import { SESSION_START_TIMEOUT, sessionStartTimeout } from '#src/features/session/model/session-start-deadline.ts';
import { overrideIsOn, standingSkews, toolchainContexts } from '#src/features/toolchain/lib/toolchain-check.ts';
import { toolchainLoosenings, type ToolchainOptions, ToolchainOptionsSchema, type ToolchainSettings, toolchainSettings } from '#src/features/toolchain/model/toolchain-options.ts';

/**
 * The context when the toolchain check could not finish, with the reason.
 */
const uncheckedToolchain = (root: string, reason: string): string => {
  return `The toolchain of ${root} was not checked: ${reason}. Check the required tools and pinned versions by hand.`;
};

/**
 * Whether a call is a prompt, which the gate answers; every other call it runs for is a session start.
 */
const isPrompt = HookInputSchema.isAnyOf(['UserPromptSubmit']);

/**
 * The prompt gate: refuses every prompt while one of the session's pins records a mismatch, unless the override
 * variable is set; the refusal names each mismatch and how to go on.
 */
const promptGate = Effect.fn('promptGate')(function* (input: HookInput, settings: ToolchainSettings, entryId: PolicyId) {
  const skews = yield* standingSkews(input, settings, entryId);
  const override = yield* overrideIsOn(settings);

  if (Array.isReadonlyArrayEmpty(skews) || override) {
    return DecisionSchema.cases.Allow.make({});
  }

  return DecisionSchema.cases.Deny.make({
    fix: `Start a new session on the pinned version. If your shell sets the version up in its init file and the check misread it, start Claude Code with ${settings.overrideEnv}=1 to go on.`,
    reason: Array.join(skews, '\n'),
  });
});

/**
 * The toolchain Policy's rule for the given options: the session-start check, and the prompt gate that refuses
 * prompts while a mismatch it recorded stands.
 */
const toolchainRule = (options: ToolchainOptions, entry: ConstructedEntry): PolicyRule => {
  const settings = toolchainSettings(options);

  return {
    events: ['SessionStart', 'UserPromptSubmit'],
    run: (input: HookInput) => {
      if (isPrompt(input)) {
        return promptGate(input, settings, entry.id);
      }

      return sessionStartRule(
        {
          check: () => {
            return toolchainContexts(input, settings, entry.id).pipe(
              Effect.catchTag('StateEntryRefused', (refused) => {
                return Effect.succeed([`A mismatch of a pinned tool could not be recorded, so prompts are not refused for it: ${refused.message}`]);
              }),
            );
          },
          unchecked: uncheckedToolchain,
        },
        settings.deadline,
      )(input);
    },
  };
};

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
export const TOOLCHAIN_CONSTRUCTOR = policyConstructor({
  failMode: 'open',
  loosenings: toolchainLoosenings,
  make: toolchainRule,
  name: PolicyConstructorNameSchema.make('toolchain'),
  options: ToolchainOptionsSchema,
  timeout: SESSION_START_TIMEOUT,
  timeoutOf: (options) => {
    return sessionStartTimeout(toolchainSettings(options).deadline);
  },
});
