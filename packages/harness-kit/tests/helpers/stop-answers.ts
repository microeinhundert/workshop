import { Function, Option } from 'effect';

import { HookInputSchema, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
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
    event: 'Stop',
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
