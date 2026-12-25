import { Array, Effect } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import type { ConstructedEntry } from '#src/features/config/model/policy-constructor.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import type { PolicyId } from '#src/features/hook/model/policy.ts';
import { sessionStartRule } from '#src/features/session/lib/session-start-check.ts';
import { overrideIsOn, standingSkews, toolchainContexts } from '#src/features/toolchain/lib/toolchain-check.ts';
import { type ToolchainOptions, type ToolchainSettings, toolchainSettings } from '#src/features/toolchain/model/toolchain-options.ts';
import { shownName } from '#src/shared/model/printed-text.ts';

/**
 * The context when the toolchain check could not finish, with the reason.
 */
const uncheckedToolchain = (root: string, reason: string): string => {
  return `The toolchain of ${shownName(root)} was not checked: ${reason}. Check the required tools and pinned versions by hand.`;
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
export const toolchainRule = (options: ToolchainOptions, entry: ConstructedEntry): RuleRun => {
  const settings = toolchainSettings(options);

  return (input: HookInput) => {
    if (isPrompt(input)) {
      return promptGate(input, settings, entry.id);
    }

    return sessionStartRule(
      {
        check: () => {
          return toolchainContexts(input, settings, entry).pipe(
            Effect.catchTag('StateEntryRefused', (refused) => {
              return Effect.succeed([`A mismatch of a pinned tool could not be recorded, so prompts are not refused for it: ${refused.message}`]);
            }),
          );
        },
        unchecked: uncheckedToolchain,
      },
      settings.deadline,
    )(input);
  };
};
