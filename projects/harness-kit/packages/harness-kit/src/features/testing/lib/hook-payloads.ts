import { Effect, Match, Option } from 'effect';

import { encodeHookInput, type HookEvent, type HookInput, HookInputSchema, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';

/**
 * The fields every stand-in hook call shares: a main session in a stand-in repository.
 */
const SESSION = {
  agentId: Option.none(),
  agentType: Option.none(),
  cwd: '/work/repository',
  sessionId: SessionIdSchema.make('session-1'),
  transcriptPath: '/work/transcript.jsonl',
};

/**
 * The fields a stand-in call of Bash with the given command has on every event of a tool call.
 */
const bashFields = (command: string) => {
  return {
    ...SESSION,
    toolInput: {
      command: Option.some(command),
      filePath: Option.none(),
      notebookPath: Option.none(),
      raw: {},
    },
    toolName: 'Bash',
    toolUseId: Option.none(),
  };
};

/**
 * The fields of a stand-in call of Bash with the given command, before it runs or after it succeeded.
 */
const bashCall = (command: string) => {
  return {
    ...bashFields(command),
    toolResponse: Option.none(),
  };
};

/**
 * The fields of a stand-in stop, after a stop hook blocked the last stop or not.
 */
const stopFields = (stopHookActive: boolean) => {
  return {
    ...SESSION,
    lastAssistantMessage: Option.none(),
    stopHookActive,
  };
};

/**
 * A `PreToolUse` call of Bash with the given command.
 */
export const preToolUse = (command: string) => {
  return HookInputSchema.cases.PreToolUse.make({
    ...bashCall(command),
  });
};

/**
 * A `PostToolUse` call of `Edit` on the given file.
 */
export const postToolUseEdit = (file: string) => {
  return HookInputSchema.cases.PostToolUse.make({
    ...SESSION,
    toolInput: {
      command: Option.none(),
      filePath: Option.some(file),
      notebookPath: Option.none(),
      raw: {},
    },
    toolName: 'Edit',
    toolResponse: Option.none(),
    toolUseId: Option.none(),
  });
};

/**
 * A `Stop` call, after a stop hook blocked the last stop or not.
 */
export const stop = (stopHookActive: boolean) => {
  return HookInputSchema.cases.Stop.make({
    ...stopFields(stopHookActive),
  });
};

/**
 * A stand-in call of the given event.
 */
export const hookInputOf = Match.type<HookEvent>().pipe(
  Match.withReturnType<HookInput>(),
  Match.when('SessionStart', () => {
    return HookInputSchema.cases.SessionStart.make({
      ...SESSION,
    });
  }),
  Match.when('UserPromptSubmit', () => {
    return HookInputSchema.cases.UserPromptSubmit.make({
      ...SESSION,
      prompt: 'Fix the build',
    });
  }),
  Match.when('PreToolUse', () => {
    return preToolUse('git status');
  }),
  Match.when('PostToolUse', () => {
    return HookInputSchema.cases.PostToolUse.make({
      ...bashCall('git status'),
    });
  }),
  Match.when('PostToolUseFailure', () => {
    return HookInputSchema.cases.PostToolUseFailure.make({
      ...bashFields('git status'),
      error: 'Exit code 128\nfatal: not a git repository',
      isInterrupt: Option.some(false),
    });
  }),
  Match.when('Stop', () => {
    return stop(false);
  }),
  Match.when('SubagentStop', () => {
    return HookInputSchema.cases.SubagentStop.make({
      ...stopFields(false),
      agentTranscriptPath: Option.none(),
    });
  }),
  Match.exhaustive,
);

/**
 * The payload Claude Code writes to a hook's standard input for the given call.
 */
export const hookPayloadOf = (input: HookInput) => {
  return encodeHookInput(input).pipe(Effect.orDie);
};

/**
 * The payload Claude Code writes to a hook's standard input for a stand-in call of the given event.
 */
export const hookPayload = (event: HookEvent) => {
  return hookPayloadOf(hookInputOf(event));
};

/**
 * A `SessionStart` call of a session working in the given folder.
 */
export const sessionStartIn = (cwd: string) => {
  return HookInputSchema.cases.SessionStart.make({
    ...SESSION,
    cwd,
  });
};
