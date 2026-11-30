import { runProcess } from '@studio/effect-kit';
import { Array, Duration, Effect, FileSystem, Number, Option, Path, pipe, Result, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * How long a command gets to stop once its call is interrupted, before it is killed. An interruption waits for that
 * kill, so this time (and about a second more for the kill itself) comes on top of the command's deadline.
 */
const SHUTDOWN_GRACE = Duration.seconds(1);

/**
 * How long measuring the installs may take, since `du` over several gigabytes of small files is the slow step; the
 * installs are then listed without sizes. It runs inside the command's deadline, which ends the whole check, sizes
 * or not, when the checks before it took long.
 */
const MEASURE_TIMEOUT = Duration.seconds(4);

/**
 * One worktree's installed dependencies: the `node_modules` folder and, when it could be measured, its size in
 * kilobytes.
 */
export interface InstalledModules {
  readonly kilobytes: Option.Option<number>;
  readonly path: string;
}

/**
 * A finite number from text, none when the text is empty, not a number, or `NaN` or an infinity.
 */
const numberFrom = (text: string) => {
  return pipe(Number.parse(text), Option.filter(globalThis.Number.isFinite));
};

/**
 * The free kilobytes on the disk that holds `directory`, as `df -Pk` reports them in the fourth column of its second
 * line; none when `df` prints something else.
 */
export const freeKilobytes = Effect.fn('freeKilobytes')(function* (directory: string) {
  const { stdout } = yield* runProcess(
    ChildProcess.make('df', ['-Pk', directory], {
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );

  return pipe(String.split(stdout, '\n'), Array.get(1), Option.map(String.split(/\s+/u)), Option.flatMap(Array.get(3)), Option.flatMap(numberFrom));
});

/**
 * The folders of the worktrees `git worktree list --porcelain` registers for the checkout at `mainRoot`, the main
 * checkout among them; none when git cannot list them.
 */
const registeredWorktrees = Effect.fnUntraced(function* (mainRoot: string) {
  const path = yield* Path.Path;

  const { exitCode, stdout } = yield* runProcess(
    ChildProcess.make('git', ['-C', mainRoot, 'worktree', 'list', '--porcelain'], {
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return Array.empty<string>();
  }

  return Array.filterMap(String.split(stdout, '\n'), (line) => {
    if (!pipe(line, String.startsWith('worktree '))) {
      return Result.failVoid;
    }

    return Result.succeed(path.resolve(pipe(line, String.slice('worktree '.length))));
  });
});

/**
 * The `node_modules` folders of the checkout's worktrees other than the main checkout and the one at `root`: those git
 * registers, wherever they are, and those below `<mainRoot>/.claude/worktrees`, which also covers one git no longer
 * lists; each folder once, however its path was spelled, and none for a checkout without any.
 */
const worktreeModules = Effect.fnUntraced(function* (mainRoot: string, root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const worktrees = path.join(mainRoot, '.claude', 'worktrees');
  const names = yield* Effect.orElseSucceed(fileSystem.readDirectory(worktrees), Array.empty<string>);
  const registered = yield* Effect.orElseSucceed(registeredWorktrees(mainRoot), Array.empty<string>);

  const modules = pipe(
    names,
    Array.map((name) => {
      return path.resolve(worktrees, name);
    }),
    Array.appendAll(registered),
    Array.dedupe,
    Array.difference([path.resolve(mainRoot), path.resolve(root)]),
    Array.sort(String.Order),
    Array.map((folder) => {
      return path.join(folder, 'node_modules');
    }),
  );

  return yield* Effect.filter(
    modules,
    (folder) => {
      return fileSystem.exists(folder);
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * One line of `du -sk`, kilobytes, a tab and the path, as an install, with an unknown size when the kilobytes are no
 * number (an empty text is not 0); none for a line without a path.
 */
const installedFrom = (line: string) => {
  const columns = String.split(line, '\t');

  return Option.all({
    kilobytes: Option.some(pipe(Array.get(columns, 0), Option.flatMap(numberFrom))),
    path: Array.get(columns, 1),
  });
};

/**
 * Measures the folders with one `du -sk`; a folder `du` could not read is left out, and the others keep their size.
 */
const measured = Effect.fnUntraced(function* (folders: readonly string[]) {
  const { stdout } = yield* runProcess(
    ChildProcess.make('du', ['-sk', '--', ...folders], {
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );

  return pipe(String.split(stdout, '\n'), Array.map(installedFrom), Array.getSomes);
});

/**
 * The `node_modules` folders of the checkout's other worktrees (see {@link worktreeModules}) with their sizes; without sizes when
 * measuring them fails or takes longer than {@link MEASURE_TIMEOUT}.
 */
export const installedModules = Effect.fn('installedModules')(function* (mainRoot: string, root: string) {
  const folders = yield* worktreeModules(mainRoot, root);

  if (!Array.isReadonlyArrayNonEmpty(folders)) {
    return Array.empty<InstalledModules>();
  }

  return yield* measured(folders).pipe(
    Effect.timeout(MEASURE_TIMEOUT),
    Effect.orElseSucceed(() => {
      return Array.map(folders, (path): InstalledModules => {
        return {
          kilobytes: Option.none(),
          path,
        };
      });
    }),
  );
});
