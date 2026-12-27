import { Array, Console, Duration, Effect, FileSystem, Option, Path, Stream, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { lintRunMessage, type ReportedPackage } from '../src/features/lint-runs/lib/lint-report.ts';
import { LintRunFailed } from '../src/features/lint-runs/lib/lint-run-failures.ts';
import { workspaceFolderList, workspaceName } from '../src/features/lint-runs/lib/workspace-folders.ts';
import { workspaceRoot } from '../src/features/lint-runs/lib/workspace-root.ts';

/**
 * How long a lint run gets to stop when its script is interrupted before it is killed.
 */
const SHUTDOWN_GRACE = Duration.seconds(5);

/**
 * How many packages the scripts lint at once: Oxlint spreads one package over the cores already, so a few runs overlap
 * the time each spends starting the type-aware tool and reading its report.
 */
export const PACKAGE_CONCURRENCY = 3;

/**
 * A package of the workspace that lints with its own configuration: its directory, its folder from the repository root,
 * which the paths of its reports start with, and its package name, which the scripts select it by and name it with in
 * their output.
 */
export interface LintedPackage extends ReportedPackage {
  readonly directory: string;
}

/**
 * The package in a workspace folder below the root, when it lints with its own configuration (it holds a
 * `vite.config.ts`).
 */
const lintedPackageIn = Effect.fn('lintedPackageIn')(function* (root: string, folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const directory = path.join(root, folder);
  const configured = yield* fileSystem.exists(path.join(directory, 'vite.config.ts'));

  if (!configured) {
    return Option.none<LintedPackage>();
  }

  const name = yield* workspaceName(root, folder);

  return Option.some<LintedPackage>({
    directory,
    folder,
    name,
  });
});

/**
 * The workspace's packages that lint with their own configuration, from the folders the root manifest's `workspaces`
 * globs name, in their order.
 */
export const lintedPackages = Effect.fn('lintedPackages')(function* () {
  const root = yield* workspaceRoot(import.meta.dirname);
  const folders = yield* workspaceFolderList(root);

  const packages = yield* Effect.forEach(
    folders,
    (folder) => {
      return lintedPackageIn(root, folder);
    },
    {
      concurrency: 'unbounded',
    },
  );

  return Array.getSomes(packages);
});

/**
 * Everything a stream of process output carried, as text.
 */
const collectText = (stream: ChildProcessSpawner.ChildProcessHandle['stdout']) => {
  return stream.pipe(Stream.decodeText, Stream.mkString);
};

/**
 * Fails the run of a package unless the tool ended with one of the exit codes it uses: 0 and, since Oxlint exits with
 * it when it still reports errors, 1. The failure carries the code in its `exitCode` field, and what went wrong in its
 * message: the command line prints the message as its error, and a field of the failure would stay out of it. The
 * tool's standard error is printed before any failure, so the message points to it rather than repeating it.
 */
export const checkExit = (name: string, tool: string, exitCode: number) => {
  if (exitCode === 0 || exitCode === 1) {
    return Effect.void;
  }

  return LintRunFailed.make({
    exitCode,
    message: lintRunMessage(name, `${tool} exited with code ${exitCode} (its standard error is above)`),
  });
};

/**
 * The failure of a lint run of a package whose tool could not be started, or whose output or exit could not be read,
 * wrapping the error of the spawn or of the platform.
 */
const toolFailed = (name: string, cause: unknown) => {
  return LintRunFailed.make({
    cause,
    message: lintRunMessage(name, 'the tool could not be started, or its output or exit could not be read'),
  });
};

/**
 * Runs `npx` with the given arguments in one package, named in its failure, prints its standard error and returns its
 * standard output and exit code. The process is scoped to this call, which stops it when the call is interrupted, and
 * both outputs are read to their end at once, so a tool that writes more than a pipe holds to either is never blocked,
 * and the exit code is read after them. A command that cannot be run, or whose exit cannot be observed (a signal ended
 * it), fails with the lint run's failure.
 */
export const runTool = Effect.fn('runTool')(
  function* (directory: string, name: string, args: readonly string[]) {
    const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

    const handle = yield* childProcessSpawner.spawn(
      ChildProcess.make('npx', args, {
        cwd: directory,
        forceKillAfter: SHUTDOWN_GRACE,
        stdin: 'ignore',
      }),
    );

    const [stdout, stderr] = yield* Effect.all([collectText(handle.stdout), collectText(handle.stderr)], {
      concurrency: 'unbounded',
    });

    // Printed whole in one call, so the runs that overlap never mix their lines, and before the exit is read, so a run
    // a signal ended still shows what it wrote.
    if (String.isNonEmpty(stderr)) {
      // Labelled as the tool's own: Wrangler, loaded by a Worker package's Vite configuration, warns here when a proxy
      // is set.
      yield* Console.error(`--- standard error of the lint tool in ${name}: its own messages, not a report ---\n${stderr}`);
    }

    const exitCode = yield* handle.exitCode;

    return {
      exitCode,
      stdout,
    };
  },
  Effect.scoped,
  (effect, _directory, name) => {
    return Effect.mapError(effect, (cause) => {
      return toolFailed(name, cause);
    });
  },
);

/**
 * Runs the lint of one package with the given Oxlint arguments, through the `effect-tsgo` wrapper its configuration
 * needs, as {@link runTool} does.
 */
export const runLint = (directory: string, name: string, args: readonly string[]) => {
  return runTool(directory, name, ['effect-tsgo', '--tsrs-lint', 'vp', 'lint', ...args]);
};
