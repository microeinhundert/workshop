import { runProcess } from '@studio/effect-kit';
import { Array, Duration, Effect, Option, Path, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * How long a git command gets to stop once its call is interrupted, before it is killed. An interruption waits for that
 * kill, so this time (and about a second more for the kill itself) comes on top of the command's deadline.
 */
const SHUTDOWN_GRACE = Duration.seconds(1);

/**
 * Where a checkout stands against the main checkout it belongs to: the main checkout's folder and how the HEADs relate.
 */
export interface CheckoutBase {
  /**
   * Whether the checkout's HEAD is the main checkout's HEAD or a descendant of it.
   */
  readonly current: boolean;
  readonly head: string;
  readonly mainHead: string;
  readonly mainRoot: string;
  readonly worktree: boolean;
}

/**
 * Runs `git -C <root>` with the arguments and returns its exit code and trimmed standard output.
 */
const git = Effect.fnUntraced(function* (root: string, args: readonly string[]) {
  const { exitCode, stdout } = yield* runProcess(
    ChildProcess.make('git', ['-C', root, ...args], {
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );

  return {
    exitCode,
    stdout: String.trim(stdout),
  };
});

/**
 * The lines a git command printed, none when it exits with an error (not a repository, a HEAD that does not exist yet).
 */
const gitLines = Effect.fnUntraced(function* (root: string, args: readonly string[]) {
  const { exitCode, stdout } = yield* git(root, args);

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return Option.none<readonly string[]>();
  }

  return Option.some(String.split(stdout, '\n'));
});

/**
 * The commit the HEAD of the checkout at `root` names, none when it cannot be read.
 */
const headOf = Effect.fnUntraced(function* (root: string) {
  const lines = yield* gitLines(root, ['rev-parse', 'HEAD']);

  return Option.flatMap(lines, Array.head);
});

/**
 * The git directory of the checkout at `root` and the common one of its repository, absolute; they differ exactly for a
 * linked worktree, and the folder above the common directory (`<main>/.git`) is the main checkout.
 */
const directoriesOf = Effect.fnUntraced(function* (root: string) {
  const lines = yield* gitLines(root, ['rev-parse', '--path-format=absolute', '--git-dir', '--git-common-dir']);

  return Option.flatMap(lines, (directories) => {
    return Option.all({
      commonDirectory: Array.get(directories, 1),
      gitDirectory: Array.get(directories, 0),
    });
  });
});

/**
 * The HEAD of the main checkout at `mainRoot` for a linked worktree, the checkout's own `head` for the main checkout.
 */
const mainHeadOf = (worktree: boolean, mainRoot: string, head: string) => {
  if (worktree) {
    return headOf(mainRoot);
  }

  return Effect.succeedSome(head);
};

/**
 * The git directories of a checkout, as {@link directoriesOf} finds them.
 */
interface Directories {
  readonly commonDirectory: string;
  readonly gitDirectory: string;
}

/**
 * The checkout at `root`, whose HEAD is `head`, against the main checkout of its repository, none when the main
 * checkout's HEAD cannot be read.
 */
const baseOf = Effect.fnUntraced(function* (root: string, { commonDirectory, gitDirectory }: Directories, head: string) {
  const path = yield* Path.Path;
  const mainRoot = path.dirname(commonDirectory);
  const worktree = gitDirectory !== commonDirectory;
  const mainHead = yield* mainHeadOf(worktree, mainRoot, head);

  if (Option.isNone(mainHead)) {
    return Option.none<CheckoutBase>();
  }

  const ancestry = yield* git(root, ['merge-base', '--is-ancestor', mainHead.value, head]);

  return Option.some<CheckoutBase>({
    current: ancestry.exitCode === ChildProcessSpawner.ExitCode(0),
    head,
    mainHead: mainHead.value,
    mainRoot,
    worktree,
  });
});

/**
 * The checkout at `root` against the main checkout it belongs to, none when `root` is no git checkout or a HEAD cannot be
 * read.
 */
export const checkoutBase = Effect.fn('checkoutBase')(function* (root: string) {
  const directories = yield* directoriesOf(root);
  const head = yield* headOf(root);

  if (Option.isNone(directories) || Option.isNone(head)) {
    return Option.none<CheckoutBase>();
  }

  return yield* baseOf(root, directories.value, head.value);
});
