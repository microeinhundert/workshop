import { Effect, Option } from 'effect';

import { AgentIdSchema, type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';

/**
 * The folder stand-in calls start in.
 */
const REPOSITORY = '/work/repository';

/**
 * A `PreToolUse` call of Bash with the given command, starting in the given folder (the stand-in repository unless
 * named).
 */
export const bashIn = (command: string, cwd = REPOSITORY): HookInput => {
  return HookInputSchema.cases.PreToolUse.make({
    ...preToolUse(command),
    cwd,
  });
};

/**
 * A `PreToolUse` call of Bash from a subagent of the given type (it carries `agent_id`), from the given folder.
 */
export const bashFromSubagent = (command: string, agentType: string, cwd = REPOSITORY): HookInput => {
  return HookInputSchema.cases.PreToolUse.make({
    ...preToolUse(command),
    agentId: Option.some(AgentIdSchema.make('agent-1')),
    agentType: Option.some(agentType),
    cwd,
  });
};

/**
 * Runs an effect for each item in order, one after another.
 */
export const inOrder = <Item, Success, Failure, Requirements>(items: readonly Item[], run: (item: Item) => Effect.Effect<Success, Failure, Requirements>) => {
  return Effect.forEach(items, run, {
    concurrency: 1,
  });
};
