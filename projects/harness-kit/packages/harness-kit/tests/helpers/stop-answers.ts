import { Function, Option } from 'effect';

import { AgentIdSchema, HookInputSchema, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';

/**
 * A stop of the session `session-1` in the given working copy, with its transcript in the given folder, which should
 * lie outside the working copy so that the transcript is no change of it.
 */
export const stopIn = (root: string, transcriptFolder: string) => {
  return HookInputSchema.cases.Stop.make({
    agentId: Option.none(),
    agentType: Option.none(),
    cwd: root,
    lastAssistantMessage: Option.none(),
    sessionId: SessionIdSchema.make('session-1'),
    stopHookActive: false,
    transcriptPath: `${transcriptFolder}/transcript.jsonl`,
  });
};

/**
 * The end of a subagent of the given type in the session of {@link stopIn}, the agent
 * `agent-1`, in the given working copy. Its own transcript lies beside the session's in
 * the given folder; without one there the kit cannot tell when the subagent started.
 */
export const subagentStopIn = (root: string, transcriptFolder: string, agentType: string) => {
  return HookInputSchema.cases.SubagentStop.make({
    agentId: Option.some(AgentIdSchema.make('agent-1')),
    agentTranscriptPath: Option.some(`${transcriptFolder}/agent-1.jsonl`),
    agentType: Option.some(agentType),
    cwd: root,
    lastAssistantMessage: Option.none(),
    sessionId: SessionIdSchema.make('session-1'),
    stopHookActive: false,
    transcriptPath: `${transcriptFolder}/transcript.jsonl`,
  });
};

/**
 * The text a decision gives the agent at a stop: a block's reason and fix, else nothing.
 */
export const blockText = (decision: Decision) => {
  return DecisionSchema.match(decision, {
    Allow: Function.constant(''),
    Ask: Function.constant(''),
    BlockStop: (block) => {
      return `${block.reason}\n${block.fix}`;
    },
    Context: Function.constant(''),
    Deny: Function.constant(''),
  });
};
