import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect, type FileSystem, Number, Option, Ref } from 'effect';

import { AgentIdSchema, HookInputSchema, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import type { SessionState } from '#src/features/session/api/session-state.ts';
import { stopCheck } from '#src/features/session/lib/stop-check.ts';
import { recordTouch } from '#src/features/session/lib/touches.ts';

/**
 * The services a stop check runs on.
 */
export type StopServices = FileSystem.FileSystem | SessionState;

/**
 * A `Stop` in the given working copy, after a stop hook blocked the last stop or not.
 */
export const stopIn = (root: string, stopHookActive: boolean) => {
  return HookInputSchema.cases.Stop.make({
    agentId: Option.none(),
    agentType: Option.none(),
    cwd: root,
    lastAssistantMessage: Option.none(),
    sessionId: SessionIdSchema.make('session-1'),
    stopHookActive,
    transcriptPath: `${root}/transcript.jsonl`,
  });
};

/**
 * A `SubagentStop` of the agent with the given id in the given working copy, in the session of {@link stopIn}, with a
 * transcript of the agent's own beside the session's.
 */
export const subagentStopIn = (root: string, agentId: string) => {
  return HookInputSchema.cases.SubagentStop.make({
    agentId: Option.some(AgentIdSchema.make(agentId)),
    agentTranscriptPath: Option.some(`${root}/agent-${agentId}.jsonl`),
    agentType: Option.some('worker'),
    cwd: root,
    lastAssistantMessage: Option.none(),
    sessionId: SessionIdSchema.make('session-1'),
    stopHookActive: true,
    transcriptPath: `${root}/transcript.jsonl`,
  });
};

/**
 * A stop of the main agent.
 */
export type StopCall = typeof HookInputSchema.cases.Stop.Type;

/**
 * What the stand-in check named `name` objects to while the state in the given reference is not `clean`, counting how
 * often it judged.
 */
const judgeWith = Effect.fnUntraced(function* (name: string, state: Ref.Ref<string>, judged: Ref.Ref<number>) {
  yield* Ref.update(judged, Number.increment);

  const current = yield* Ref.get(state);

  return Option.liftPredicate(
    {
      fix: `Clean up after ${name}.`,
      reason: `${name} sees ${current}.`,
      state: current,
    },
    () => {
      return current !== 'clean';
    },
  );
});

/**
 * A stand-in stop check, named `name`, that objects while the state in the given reference is not `clean`, and
 * counts how often it judged.
 */
export const checkOf = (name: string, state: Ref.Ref<string>, judged: Ref.Ref<number>) => {
  const run = stopCheck({
    id: PolicyIdSchema.make(name),
    judge: () => {
      return judgeWith(name, state, judged);
    },
  });

  return {
    events: ['Stop'],
    failMode: 'open',
    id: PolicyIdSchema.make(name),
    run,
    timeout: Duration.seconds(5),
  } as const satisfies Policy<StopServices>;
};

/**
 * A repository on `main`, touched by the session, and the stop checks' shared stand-in state.
 */
export const touchedRepository = Effect.gen(function* () {
  const root = yield* temporaryDirectory({
    '.git/HEAD': 'ref: refs/heads/main\n',
    'transcript.jsonl': '',
  });

  yield* recordTouch(stopIn(root, false), root);

  return {
    judged: yield* Ref.make(0),
    root,
    state: yield* Ref.make('dirty'),
  };
});
