import { filesBelow, runBoundedProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Array, Cache, Context, Duration, Effect, Fiber, FileSystem, Schema, Scope } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { LauncherNotBuilt } from '#tests/helpers/launcher-build-failures.ts';
import { BUILD_FOLDER } from '#tests/helpers/test-build.ts';

/**
 * The folders of the Launchers the tests open, each with a main module of its own.
 */
export const LauncherSource = Schema.Literals(['tests/reported', 'tests/served', 'tests/stand-in', 'tests/whole']);

/**
 * The folder of a Launcher the tests open.
 */
export type LauncherSource = typeof LauncherSource.Type;

/**
 * How long a build may take: a little less than the shortest limit of a test that waits for one, so that the test says
 * that the build hangs instead of running into its own limit without a word.
 */
const BUILD_DEADLINE = Duration.seconds(110);

/**
 * The Launcher's folder, two above this one.
 */
const LAUNCHER_FOLDER = `${import.meta.dirname}/../..`;

/**
 * The failure of the build with the reason.
 */
const notBuilt = (source: LauncherSource, reason: string) => {
  return LauncherNotBuilt.make({
    message: `The Launcher of ${source} was not built: ${reason}`,
  });
};

/**
 * Makes the empty folder of a build, which is removed with the scope. It lies in the
 * package, whose manifest says that the program is an ES module, and no other run has it.
 */
const emptyBuildFolder = Effect.fnUntraced(function* (source: LauncherSource) {
  const fileSystem = yield* FileSystem.FileSystem;
  const directory = `${LAUNCHER_FOLDER}/${source}/dist`;

  yield* fileSystem.makeDirectory(directory, {
    recursive: true,
  });

  return yield* fileSystem.makeTempDirectoryScoped({
    directory,
    prefix: 'run-',
  });
});

/**
 * Takes the right to write from every file of the build, so that no test changes what the others open.
 */
const lockFiles = Effect.fnUntraced(function* (build: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const files = yield* filesBelow(build);

  yield* Effect.forEach(
    files,
    (file) => {
      return fileSystem.chmod(`${build}/${file}`, 0o444);
    },
    {
      concurrency: 'unbounded',
      discard: true,
    },
  );
});

/**
 * Builds the Launcher of the source into the folder, as React
 * Router's command does it for the real one: gives the folder.
 */
const buildLauncher = Effect.fnUntraced(function* (source: LauncherSource, build: string) {
  const command = ChildProcess.make('npx', ['--no-install', 'react-router', 'build', source], {
    cwd: LAUNCHER_FOLDER,
    env: {
      [BUILD_FOLDER]: build,
      // As the Launcher people download is built. The test's own runner says
      // `test` here, and a library then leaves out what a page may not do.
      NODE_ENV: 'production',
    },
    extendEnv: true,
    forceKillAfter: WRITE_GRACE,
    stdin: 'ignore',
  });

  const { exitCode, stderr, stdout } = yield* Effect.mapError(runBoundedProcess(command, BUILD_DEADLINE), ({ message }) => {
    return notBuilt(source, `its build ${message}`);
  });

  if (exitCode !== 0) {
    return yield* notBuilt(source, `its build ended with exit code ${exitCode}\n${stdout}${stderr}`);
  }

  yield* lockFiles(build);

  return build;
});

/**
 * The builds of a run: each source is built once, when it is first asked for, and lives as long as the scope. A build
 * is the run's and not of the test that asked first, so it goes on where that test gives up, and one that failed fails
 * for everybody who asks. Once they are forgotten, as before Vitest's watch mode runs tests again, each is built anew.
 */
export const launcherBuilds = Effect.gen(function* () {
  const scope = yield* Effect.scope;
  // Made before any build is started, so that every build has ended before its folder is removed.
  const folders = yield* Scope.fork(scope);

  const services = yield* Effect.map(Effect.context<ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem>(), Context.pick(ChildProcessSpawner.ChildProcessSpawner, FileSystem.FileSystem));

  const builds = yield* Cache.make({
    capacity: Array.length(LauncherSource.literals),
    // It only starts the build, so that nobody who gives up can end it half-way, and with the run's services: a cache
    // prefers those of who asks, whose scope ends with the request.
    lookup: (source: LauncherSource) => {
      return emptyBuildFolder(source).pipe(
        Scope.provide(folders),
        Effect.andThen((build) => {
          return buildLauncher(source, build);
        }),
        Effect.forkIn(scope),
        Effect.provideContext(services),
      );
    },
  });

  return {
    folderOf: Effect.fnUntraced(function* (source: LauncherSource) {
      const building = yield* Cache.get(builds, source);

      return yield* Fiber.join(building);
    }),
    forget: Cache.invalidateAll(builds),
  };
});
