import { Option, Predicate } from 'effect';

import { type AgentIdSchema, type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';

/**
 * A Bash tool call as the command guards read it: the command line, the folder it starts in and the agent that makes
 * it.
 */
export interface BashCall {
  readonly agentId: Option.Option<typeof AgentIdSchema.Type>;
  readonly agentType: Option.Option<string>;
  readonly command: string;
  /**
   * The folder the command line starts in (the payload's `cwd`).
   */
  readonly cwd: string;
}

/**
 * The Bash call a hook call makes, before or after it runs; none for any other call, or one without a command.
 */
export const bashCallOf = (input: HookInput): Option.Option<BashCall> => {
  return Option.flatMap(Option.liftPredicate(input, HookInputSchema.isAnyOf(['PreToolUse', 'PostToolUse'])), (toolCall) => {
    const command = Option.filter(toolCall.toolInput.command, Predicate.isString);

    return Option.map(
      Option.filter(command, () => {
        return toolCall.toolName === 'Bash';
      }),
      (text) => {
        return {
          agentId: toolCall.agentId,
          agentType: toolCall.agentType,
          command: text,
          cwd: toolCall.cwd,
        };
      },
    );
  });
};
