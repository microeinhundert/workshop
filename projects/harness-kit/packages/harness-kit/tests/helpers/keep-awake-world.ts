import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Context, Duration, Effect, Function, Option } from 'effect';

import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { HookInputSchema, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type Policy, PolicyIdSchema, providePolicy } from '#src/features/hook/model/policy.ts';
import { KeepAwakeProcesses } from '#src/features/power/api/keep-awake-processes.ts';
import { keepAwakePolicy } from '#src/features/power/lib/keep-awake.ts';
import type { KeepAwakeOptions } from '#src/features/power/model/keep-awake-options.ts';
import { decodeKeepAwakeRecord, type KeepAwakeRecord } from '#src/features/power/model/keep-awake.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { runningCommands, standInProcesses } from '#tests/helpers/keep-awake-processes.ts';

/**
 * The command line of the stand-in keep-awake command.
 */
export const CAFFEINATE = 'caffeinate -i -t 3600';

/**
 * The keep-awake options most cases configure: the stand-in command, re-armed on a blocked stop.
 */
export const OPTIONS: KeepAwakeOptions = {
  command: ['caffeinate', '-i', '-t', '3600'],
  rearmOnStopBlock: true,
};

/**
 * The keep-awake options of an entry that writes none: the first default command the machine has.
 */
export const NO_COMMAND: KeepAwakeOptions = {
  rearmOnStopBlock: true,
};

/**
 * The fields of a call of the given session in the given working copy.
 */
const callFields = (root: string, session: string) => {
  return {
    agentId: Option.none(),
    agentType: Option.none(),
    cwd: root,
    sessionId: SessionIdSchema.make(session),
    transcriptPath: `${root}/transcript.jsonl`,
  };
};

/**
 * A prompt of the given session in the given working copy.
 */
export const promptIn = (root: string, session: string) => {
  return HookInputSchema.cases.UserPromptSubmit.make({
    ...callFields(root, session),
    prompt: 'Fix the build',
  });
};

/**
 * A stop of the given session in the given working copy.
 */
export const stopIn = (root: string, session: string) => {
  return HookInputSchema.cases.Stop.make({
    ...callFields(root, session),
    lastAssistantMessage: Option.none(),
    stopHookActive: false,
  });
};

/**
 * A stand-in Policy of the prompt and the stop that always answers the given Decision.
 */
export const answering = (decision: Decision): Policy => {
  return {
    events: ['Stop', 'UserPromptSubmit'],
    failMode: 'closed',
    id: PolicyIdSchema.make('stand-in'),
    run: Function.constant(Effect.succeed(decision)),
    timeout: Duration.seconds(1),
  };
};

/**
 * A stand-in stop check's block.
 */
export const LINT_BLOCK = answering(
  DecisionSchema.cases.BlockStop.make({
    fix: 'Fix the lint.',
    reason: 'Lint fails.',
  }),
);

/**
 * A repository on `main` for the session state (adapted by the given function, to make it fail), the stand-in processes
 * with the given programs installed, a dispatcher of the keep-awake Policy with the given options after the given other
 * Policies, and what a session's state then shows: the processes running, by PID, and the record of its PID file.
 */
export const keepAwakeWorldWith = Effect.fnUntraced(function* (installed: readonly string[], options: KeepAwakeOptions, adaptState: (sessionState: SessionState['Service']) => SessionState['Service']) {
  const root = yield* temporaryDirectory({
    '.git/HEAD': 'ref: refs/heads/main\n',
  });

  const sessionState = yield* SessionState;
  const { processes, table } = yield* standInProcesses(installed);
  const keepAwake = providePolicy(keepAwakePolicy(options), Context.make(SessionState, adaptState(sessionState)).pipe(Context.add(KeepAwakeProcesses, processes)));

  /**
   * Answers a hook call with the given other Policies and then the keep-awake Policy.
   */
  const dispatch = (input: Parameters<Policy['run']>[0], others: readonly Policy[]) => {
    return dispatchHook([...others, keepAwake], input);
  };

  /**
   * What the given session's state shows: the processes running, by PID, and the record of its PID file.
   */
  const observe = Effect.fnUntraced(function* (session: string) {
    const text = yield* sessionState.read(promptIn(root, session), 'keep-awake');
    const record = yield* Effect.transposeOption(Option.map(text, decodeKeepAwakeRecord));
    const running = yield* runningCommands(table);

    return {
      record,
      running,
    };
  });

  return {
    dispatch,
    observe,
    root,
    table,
  };
});

/**
 * {@link keepAwakeWorldWith} on the real session state.
 */
export const keepAwakeWorld = (installed: readonly string[], options: KeepAwakeOptions) => {
  return keepAwakeWorldWith(installed, options, Function.identity);
};

/**
 * The PID a session's PID file records, if any.
 */
export const recordedPid = (seen: { readonly record: Option.Option<KeepAwakeRecord> }) => {
  return Option.map(seen.record, (record) => {
    return record.pid;
  });
};
