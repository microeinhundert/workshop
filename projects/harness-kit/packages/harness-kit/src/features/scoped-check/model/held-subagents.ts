import { Array, Effect, Option } from 'effect';

import { type HookEvent, type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';

/**
 * The option of a stop check that names the agent types it also holds.
 */
interface HeldSubagents {
  readonly subagentTypes: readonly string[];
}

/**
 * What a stop check's constructor matches: the main agent's stop, and a subagent's only where the option names a type,
 * so that `settings sync` writes no hook for it otherwise.
 */
export const heldStopMatchers = ({ subagentTypes }: HeldSubagents) => {
  const events: readonly HookEvent[] = Array.isReadonlyArrayNonEmpty(subagentTypes) ? ['Stop', 'SubagentStop'] : ['Stop'];

  return {
    events,
  };
};

/**
 * A stop check's gate: every stop of the main agent passes, and the end of a subagent of a named type. Claude Code
 * calls the hook at the end of every subagent, whose others are let go before the check's module loads.
 */
export const heldStopGate = ({ subagentTypes }: HeldSubagents) => {
  return (input: HookInput) => {
    if (!HookInputSchema.guards.SubagentStop(input)) {
      return Effect.succeed(true);
    }

    const isNamed = Option.exists(input.agentType, (agentType) => {
      return Array.contains(subagentTypes, agentType);
    });

    return Effect.succeed(isNamed);
  };
};
