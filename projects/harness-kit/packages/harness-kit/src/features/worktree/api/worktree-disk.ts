import { runProcess } from '@microeinhundert/effect-kit';
import { Array, BigInt, ByteSize, type Duration, Effect, FileSystem, Option, Path, pipe, Result, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { COMMAND_SHUTDOWN_GRACE } from '#src/features/session/model/session-start-deadline.ts';

/**
 * One worktree's installed dependencies: the `node_modules` folder and, when it could be measured, its size.
 */
export interface InstalledModules {
  readonly path: string;
  readonly size: Option.Option<ByteSize.ByteSize>;
}

/**
 * A size from a count of kibibytes, as `df -k` and `du -k` print them; none when the text is empty, no whole number
 * or negative.
 */
const kibibytesFrom = (text: string) => {
  return pipe(BigInt.fromString(text), Option.filter(BigInt.isGreaterThanOrEqualTo(0n)), Option.map(ByteSize.kibibytes));
};

/**
 * The free space on the disk that holds `directory`, as `df -Pk` reports it in kibibytes in the fourth column of its
 * second line; none when `df` prints something else.
 */
export const freeSpace = Effect.fn('freeSpace')(function* (directory: string) {
  const { stdout } = yield* runProcess(
    ChildProcess.make('df', ['-Pk', directory], {
      forceKillAfter: COMMAND_SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );

  return pipe(String.split(stdout, '\n'), Array.get(1), Option.map(String.split(/\s+/u)), Option.flatMap(Array.get(3)), Option.flatMap(kibibytesFrom));
});

/**
 * The folders of the worktrees `git worktree list --porcelain` registers for the checkout at `mainRoot`, the main
 * checkout among them; none when git cannot list them.
 */
const registeredWorktrees = Effect.fnUntraced(function* (mainRoot: string) {
  const path = yield* Path.Path;

  const { exitCode, stdout } = yield* runProcess(
    ChildProcess.make('git', ['-C', mainRoot, 'worktree', 'list', '--porcelain'], {
      forceKillAfter: COMMAND_SHUTDOWN_GRACE,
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
 * Where the disk check looks for installs: the main checkout and the checkout the session works in, which are left
 * out, and the folder where worktrees are made.
 */
export interface InstallSearch {
  readonly mainRoot: string;
  readonly root: string;
  /**
   * The folder below the main checkout where worktrees are made, relative to it.
   */
  readonly worktreesFolder: string;
}

/**
 * The names in a folder; none when it does not exist.
 */
const namesIn = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* fileSystem.readDirectory(folder).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed(Array.empty<string>());
    }),
  );
});

/**
 * The `node_modules` folders of the checkout's worktrees other than the main checkout and the one at `root`: those git
 * registers, wherever they are, and those below `<mainRoot>/<worktreesFolder>`, which also covers one git no longer
 * lists; each folder once, however its path was spelled, and none for a checkout without any.
 */
const worktreeModules = Effect.fnUntraced(function* ({ mainRoot, root, worktreesFolder }: InstallSearch) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const worktrees = path.resolve(mainRoot, worktreesFolder);

  const names = yield* namesIn(worktrees);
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
 * One line of `du -sk`, kibibytes, a tab and the path, as an install, with an unknown size when the kibibytes are no
 * number (an empty text is not 0); none for a line without a path.
 */
const installedFrom = (line: string) => {
  const columns = String.split(line, '\t');

  return Option.all({
    path: Array.get(columns, 1),
    size: Option.some(pipe(Array.get(columns, 0), Option.flatMap(kibibytesFrom))),
  });
};

/**
 * Measures the folders with one `du -sk`; a folder `du` could not read is left out, and the others keep their size.
 * With `hardLinked`, as the installs of a package manager that hard-links them from its store share their files, `-l`
 * counts each folder's files whole, so the first folder measured does not take every shared file's size.
 */
const measured = Effect.fnUntraced(function* (folders: readonly string[], hardLinked: boolean) {
  const { stdout } = yield* runProcess(
    ChildProcess.make('du', [hardLinked ? '-skl' : '-sk', '--', ...folders], {
      forceKillAfter: COMMAND_SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );

  return pipe(String.split(stdout, '\n'), Array.map(installedFrom), Array.getSomes);
});

/**
 * The `node_modules` folders of the checkout's other worktrees (see {@link worktreeModules}) with their sizes, each
 * counted whole when the package manager hard-links them (`hardLinked`); without sizes when measuring them fails or
 * takes longer than `measureTimeout`, since `du` over gigabytes of small files is the slow step.
 */
export const installedModules = Effect.fn('installedModules')(function* (search: InstallSearch, measureTimeout: Duration.Duration, hardLinked: boolean = false) {
  const folders = yield* worktreeModules(search);

  if (!Array.isReadonlyArrayNonEmpty(folders)) {
    return Array.empty<InstalledModules>();
  }

  return yield* measured(folders, hardLinked).pipe(
    Effect.timeout(measureTimeout),
    Effect.orElseSucceed(() => {
      return Array.map(folders, (path): InstalledModules => {
        return {
          path,
          size: Option.none(),
        };
      });
    }),
  );
});
