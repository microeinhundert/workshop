import { PROCESS_GRACE, type ProcessRun, type ProcessUnfinished, runBoundedProcess, unfinishedReport } from '@microeinhundert/effect-kit';
import { Array, type Duration, Effect, Function, Option, Stream, String, Struct } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { GitFailed, GitRefused } from '#src/shared/lib/git-failures.ts';

/**
 * The environment every command of a working copy runs with beside the inherited one, a write (a tool's add,
 * commit and push) as much as a read: no optional locks, so `git status` never writes the index another git holds, and
 * no prompt for credentials, so a git that needs a password fails at once instead of waiting for input that never
 * comes.
 */
const GIT_ENVIRONMENT = {
  GIT_OPTIONAL_LOCKS: '0',
  GIT_TERMINAL_PROMPT: '0',
};

/**
 * The variables that point git at another repository, work tree, index or object store, or add configuration, each set
 * to `undefined`, which removes it from what a command inherits. A git hook sets them for what it starts (a pre-commit
 * hook runs with `GIT_DIR` and `GIT_INDEX_FILE`), so a command that must act on its folder alone, whoever started the
 * tool, passes them as its `environment`.
 */
export const REDIRECTING_GIT = {
  GIT_ALTERNATE_OBJECT_DIRECTORIES: undefined,
  GIT_COMMON_DIR: undefined,
  GIT_CONFIG: undefined,
  GIT_CONFIG_PARAMETERS: undefined,
  GIT_DIR: undefined,
  GIT_INDEX_FILE: undefined,
  GIT_NAMESPACE: undefined,
  GIT_OBJECT_DIRECTORY: undefined,
  GIT_PREFIX: undefined,
  GIT_WORK_TREE: undefined,
} as const satisfies { readonly [Name in string]: undefined };

/**
 * Variables a command runs with: a value sets one, `undefined` removes an inherited one.
 */
export type ProcessEnvironment = { readonly [Name in string]: string | undefined };

/**
 * A git command as the failure names it.
 */
const commandOf = (args: readonly string[]) => {
  return `git ${Array.join(args, ' ')}`;
};

/**
 * A git command: its arguments and the folder it runs in.
 */
interface GitCommand {
  readonly args: readonly string[];
  readonly folder: string;
}

/**
 * The failure of a git command, naming it, its folder and why.
 */
export const failedCommand = (command: GitCommand, reason: GitFailed['reason'], why: string) => {
  return GitFailed.make({
    args: command.args,
    folder: command.folder,
    message: `${commandOf(command.args)} in ${command.folder}: ${why}`,
    reason,
  });
};

/**
 * The failure of a git command that ended with an exit code the caller has no answer for.
 */
const refused = (command: GitCommand, ran: ProcessRun) => {
  const reason = GitRefused.make({
    exitCode: ran.exitCode,
    message: `git exited with ${ran.exitCode}`,
    stderr: ran.stderr,
  });

  return failedCommand(command, reason, `exit ${ran.exitCode}: ${String.trim(ran.stderr)}`);
};

/**
 * The failure of a git command that did not run to an exit code, in the words every tool's unfinished process gets
 * (`unfinishedReport`), naming the command and its folder.
 */
const unfinished = (command: GitCommand) => {
  return ({ reason }: ProcessUnfinished) => {
    return GitFailed.make({
      args: command.args,
      folder: command.folder,
      message: unfinishedReport(`${commandOf(command.args)} in ${command.folder}`, reason).message,
      reason,
    });
  };
};

/**
 * How long a git command may take, and how long it has to end once it is stopped before it is killed.
 */
export interface GitLimits {
  /**
   * How long the command may take before it is stopped.
   */
  readonly deadline: Duration.Duration;
  /**
   * Variables the command runs with beside the inherited ones and those every command gets, over both:
   * `REDIRECTING_GIT` for a git that acts on its folder alone, a test's identity and configuration.
   */
  readonly environment?: ProcessEnvironment;
  /**
   * How long the process has to end after `SIGTERM` before it is killed; `PROCESS_GRACE` when not given.
   */
  readonly grace?: Duration.Duration;
}

/**
 * How git runs: its limits, and what it reads.
 */
export interface GitRunSettings extends GitLimits {
  /**
   * The text git reads on standard input (the paths of `check-ignore --stdin`); it reads nothing when not given.
   */
  readonly input?: string;
}

/**
 * Runs git with the given arguments in a working copy under the given limits and gives its exit code and both outputs,
 * whatever the exit code; fails with `GitFailed` when git cannot run, is lost, is stopped by a signal or has not ended
 * after the deadline.
 */
export const gitRunWithin = Effect.fn('gitRunWithin')(function* (root: string, args: readonly string[], limits: GitRunSettings) {
  return yield* runBoundedProcess(
    ChildProcess.make('git', args, {
      cwd: root,
      env: Struct.assign(GIT_ENVIRONMENT, limits.environment ?? {}),
      extendEnv: true,
      forceKillAfter: limits.grace ?? PROCESS_GRACE,
      stdin: Option.match(Option.fromUndefinedOr(limits.input), {
        onNone: Function.constant<ChildProcess.CommandInput>('ignore'),
        onSome: (text) => {
          return Stream.encodeText(Stream.make(text));
        },
      }),
    }),
    limits.deadline,
  ).pipe(
    Effect.mapError(
      unfinished({
        args,
        folder: root,
      }),
    ),
  );
});

/**
 * Runs git with the given arguments in a working copy and gives its exit code and both outputs, whatever the exit code;
 * fails with `GitFailed` when git cannot run, is lost, is stopped by a signal or has not ended after the deadline. A
 * caller that reads an answer from a non-zero exit code (`1` for no, `128` for no repository) uses this.
 */
export const gitRun = (root: string, args: readonly string[], deadline: Duration.Duration) => {
  return gitRunWithin(root, args, {
    deadline,
  });
};

/**
 * Runs git and gives its standard output as written; fails with `GitFailed` (a `GitRefused` reason, naming the exit
 * code and what git wrote to standard error) on any exit code but 0.
 */
export const gitStdout = Effect.fn('gitStdout')(function* (root: string, args: readonly string[], deadline: Duration.Duration) {
  const ran = yield* gitRun(root, args, deadline);

  if (ran.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* refused(
      {
        args,
        folder: root,
      },
      ran,
    );
  }

  return ran.stdout;
});

/**
 * {@link gitStdout}, trimmed.
 */
export const gitText = Effect.fn('gitText')(function* (root: string, args: readonly string[], deadline: Duration.Duration) {
  const output = yield* gitStdout(root, args, deadline);

  return String.trim(output);
});

/**
 * Runs git and gives its standard output without the final line break when it exits 0, and none when git answers with
 * another exit code (an unset setting, an unknown ref, no repository). A git that does not run fails with `GitFailed`.
 */
export const gitRead = Effect.fn('gitRead')(function* (root: string, args: readonly string[], deadline: Duration.Duration) {
  const ran = yield* gitRun(root, args, deadline);

  if (ran.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return Option.none<string>();
  }

  return Option.some(String.trimEnd(ran.stdout));
});

/**
 * The standard output of a git whose exit code 1 answers no, as written: none for 1, and a failure for any other exit
 * code but 0.
 */
export const foundOutput = Effect.fnUntraced(function* (command: GitCommand, ran: ProcessRun) {
  if (ran.exitCode === ChildProcessSpawner.ExitCode(1)) {
    return Option.none<string>();
  }

  if (ran.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* refused(command, ran);
  }

  return Option.some(ran.stdout);
});

/**
 * Runs git, whose exit code 1 answers no: its trimmed standard output when it exits 0, none when it exits 1 (`git
 * merge-base` for histories with no commit in common, `git check-ignore` for a path that is not ignored), and a failure
 * for any other exit code, which is no answer (`128` is no repository or an unknown revision).
 */
export const gitFind = Effect.fn('gitFind')(function* (root: string, args: readonly string[], deadline: Duration.Duration) {
  const ran = yield* gitRun(root, args, deadline);

  const found = yield* foundOutput(
    {
      args,
      folder: root,
    },
    ran,
  );

  return Option.map(found, String.trim);
});
