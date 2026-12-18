import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, ConfigProvider, Context, Effect, Function, Match, Option, type Schema, Tuple } from 'effect';

import { configuredPolicies } from '#src/features/config/lib/policy-source.ts';
import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { type HookInput, HookInputSchema, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { HookPolicies, type HookPolicyList } from '#src/features/hook/model/hook-policies.ts';
import { providePolicy } from '#src/features/hook/model/policy.ts';
import { hookInputOf } from '#src/features/testing/lib/hook-payloads.ts';

/**
 * A stand-in project for the built-in Policies: a git working copy holding a harness configuration and other files, and
 * the home folder of the user who runs the session. Its guarded configuration file is `harness.config.json`, unlike the
 * repository's, which is a `.ts` file: a test script that names the `.ts` file touches nothing the stand-in guards, so
 * the Policies allow it.
 */
export interface ProtectedProject {
  readonly home: string;
  readonly root: string;
}

/**
 * A git working copy on `main` holding `harness.config.json` with the given configuration and the given files, with a
 * home folder of its own.
 */
export const protectedProject = Effect.fnUntraced(function* (config: Schema.Json, files: FileTree = {}) {
  const root = yield* temporaryDirectory({
    '.git/HEAD': 'ref: refs/heads/main\n',
    'harness.config.json': config,
    ...files,
  });

  const home = yield* temporaryDirectory();

  const project: ProtectedProject = {
    home,
    root,
  };

  return project;
});

/**
 * Variables of the environment a stand-in session started with, by name.
 */
export type SessionVariables = {
  readonly [name in string]: string;
};

/**
 * A stand-in `PreToolUse` call.
 */
type ToolCall = Extract<
  HookInput,
  {
    readonly _tag: 'PreToolUse';
  }
>;

/**
 * The Policies the built-in constructors build from the project's configuration, loaded and run as a hook in the
 * project loads and runs them: in an environment with `CLAUDE_PROJECT_DIR`, `HOME` and `TMPDIR` set for the project and
 * the given variables of the session's environment.
 */
export const projectPolicies = Effect.fnUntraced(function* (project: ProtectedProject, variables: SessionVariables = {}) {
  const environment = ConfigProvider.fromUnknown({
    CLAUDE_PROJECT_DIR: project.root,
    HOME: project.home,
    TMPDIR: project.home,
    ...variables,
  });

  const list = yield* configuredPolicies(BUILT_IN_CONSTRUCTORS, Option.none()).pipe(Effect.provideService(ConfigProvider.ConfigProvider, environment));

  return HookPolicies.of({
    policies: Array.map(list.policies, (policy) => {
      return providePolicy(policy, Context.make(ConfigProvider.ConfigProvider, environment));
    }),
  });
});

/**
 * The fields of a stand-in tool call in the given folder.
 */
const callFields = (cwd: string) => {
  return {
    agentId: Option.none(),
    agentType: Option.none(),
    cwd,
    sessionId: SessionIdSchema.make('session-1'),
    transcriptPath: '/work/transcript.jsonl',
  };
};

/**
 * A `PreToolUse` call of Bash with the given command, run in the given folder.
 */
export const bashIn = (cwd: string, command: string): ToolCall => {
  return HookInputSchema.cases.PreToolUse.make({
    ...callFields(cwd),
    toolInput: {
      command: Option.some(command),
      filePath: Option.none(),
      notebookPath: Option.none(),
      raw: {},
    },
    toolName: 'Bash',
    toolResponse: Option.none(),
    toolUseId: Option.none(),
  });
};

/**
 * The tool input of an edit tool on the given file: a notebook's path for `NotebookEdit`, a file's for the others.
 */
export const toolInputOf = (toolName: string, file: string) => {
  return Match.value(toolName).pipe(
    Match.when('NotebookEdit', () => {
      return {
        command: Option.none(),
        filePath: Option.none(),
        notebookPath: Option.some(file),
        raw: {},
      };
    }),
    Match.orElse(() => {
      return {
        command: Option.none(),
        filePath: Option.some(file),
        notebookPath: Option.none(),
        raw: {},
      };
    }),
  );
};

/**
 * A `PreToolUse` call of an editing tool on the given file, from the given folder.
 */
export const editIn = (cwd: string, toolName: string, file: string): ToolCall => {
  return HookInputSchema.cases.PreToolUse.make({
    ...callFields(cwd),
    toolInput: toolInputOf(toolName, file),
    toolName,
    toolResponse: Option.none(),
    toolUseId: Option.none(),
  });
};

/**
 * What the given Policies answer a Bash command run at the project's root: the denial's text, else the context, else
 * `allowed`. It cannot see an ask: a call the Policies ask the user about answers `allowed` too, so a test of what is
 * asked reads `outcomeOf` (or `questionTo` for the question).
 */
export const answerTo = Effect.fn('answerTo')(function* (list: HookPolicyList, call: ToolCall) {
  const verdict = yield* dispatchHook(list.policies, call);

  return Option.getOrElse(verdict.denial, () => {
    return Option.getOrElse(verdict.context, Function.constant('allowed'));
  });
});

/**
 * What the given Policies say at a session start: the context they add, empty when they add none. A configuration that
 * does not load answers here, naming its error and the fix, and lets every tool call through.
 */
export const sessionNotice = Effect.fn('sessionNotice')(function* (list: HookPolicyList) {
  const verdict = yield* dispatchHook(list.policies, hookInputOf('SessionStart'));

  return Option.getOrElse(verdict.context, Function.constant(''));
});

/**
 * A configuration with no entries of its own.
 */
export const EMPTY_CONFIG = {
  policies: [],
};

/**
 * Whether the given Policies refuse a call.
 */
export const refuses = Effect.fn('refuses')(function* (list: HookPolicyList, call: ToolCall) {
  const verdict = yield* dispatchHook(list.policies, call);

  return Option.isSome(verdict.denial);
});

/**
 * Whether the given Policies refuse each of the given Bash commands, run at the given folder: one `boolean` per command
 * in order, `true` for a refusal and `false` for anything else (an ask and an allowance alike; `outcomes` tells those
 * apart, with the words `'refuse' | 'ask' | 'allow'`).
 */
export const refusals = (list: HookPolicyList, cwd: string, commands: readonly string[]) => {
  return Effect.forEach(
    commands,
    (command) => {
      return refuses(list, bashIn(cwd, command));
    },
    {
      concurrency: 1,
    },
  );
};

/**
 * How Policies answer a call: `refuse` for a denial, `ask` for a question to the user, `allow` otherwise.
 */
export type Outcome = 'allow' | 'ask' | 'refuse';

/**
 * How the given Policies answer a call.
 */
export const outcomeOf = Effect.fn('outcomeOf')(function* (list: HookPolicyList, call: ToolCall) {
  const verdict = yield* dispatchHook(list.policies, call);

  const asked: Outcome = Option.isSome(verdict.question) ? 'ask' : 'allow';
  const outcome: Outcome = Option.isSome(verdict.denial) ? 'refuse' : asked;

  return outcome;
});

/**
 * How the given Policies answer each of the given Bash commands, run at the given folder: one {@link Outcome} per
 * command in order, `'refuse'`, `'ask'` or `'allow'` (`refusals` answers `boolean`s instead).
 */
export const outcomes = (list: HookPolicyList, cwd: string, commands: readonly string[]) => {
  return Effect.forEach(
    commands,
    (command) => {
      return outcomeOf(list, bashIn(cwd, command));
    },
    {
      concurrency: 1,
    },
  );
};

/**
 * Each of the given Bash commands paired with how the Policies of a new project with the given configuration answer
 * it at the project's root.
 */
export const answeredIn = Effect.fnUntraced(function* (config: Schema.Json, commands: readonly string[]) {
  const project = yield* protectedProject(config);
  const list = yield* projectPolicies(project);
  const found = yield* outcomes(list, project.root, commands);

  return Array.zip(commands, found);
});

/**
 * Each of the given commands paired with the one answer a test expects of all of them.
 */
export const expecting = (commands: readonly string[], outcome: Outcome) => {
  return Array.map(commands, (command) => {
    return Tuple.make(command, outcome);
  });
};

/**
 * The question the given Policies ask the user about a call: none for a call they allow or refuse.
 */
export const questionTo = Effect.fn('questionTo')(function* (list: HookPolicyList, call: ToolCall) {
  const verdict = yield* dispatchHook(list.policies, call);

  return verdict.question;
});
