import { runProcess } from '@studio/effect-kit';
import { Array, Console, Duration, Effect, FileSystem, Path, Schema } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * A step of the measurement failed: a build, a git command or a run of the bin.
 */
export class MeasurementFailed extends Schema.TaggedError<
  MeasurementFailed,
  {
    readonly brand: unique symbol;
  }
>()('MeasurementFailed', {
  message: Schema.String,
}) {}

/**
 * How long a step may take to stop once interrupted before it is killed.
 */
export const SHUTDOWN_GRACE = Duration.seconds(5);

/**
 * A build the measurement compares: its name, the package folder it was built in and the project its hooks run in.
 */
export interface Build {
  readonly name: 'after' | 'before';
  readonly packageRoot: string;
  readonly project: string;
}

/**
 * Runs a command and fails unless it exits 0, naming it and its standard error.
 */
const run = Effect.fn('run')(function* (command: string, args: readonly string[], cwd: string) {
  const ended = yield* runProcess(
    ChildProcess.make(command, args, {
      cwd,
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(
    Effect.mapError((error) => {
      return MeasurementFailed.make({
        message: `${command} ${Array.join(args, ' ')} could not run: ${error.message}`,
      });
    }),
  );

  if (ended.exitCode !== 0) {
    return yield* MeasurementFailed.make({
      message: `${command} ${Array.join(args, ' ')} exited ${ended.exitCode} in ${cwd}:\n${ended.stderr}`,
    });
  }

  return ended;
});

/**
 * A detached worktree of the repository at the given revision in the given folder, removed with the scope.
 */
const baseCheckout = Effect.fn('baseCheckout')(function* (repository: string, revision: string, folder: string) {
  return yield* Effect.acquireRelease(Effect.as(run('git', ['-C', repository, 'worktree', 'add', '--detach', folder, revision], repository), folder), () => {
    return Effect.ignore(run('git', ['-C', repository, 'worktree', 'remove', '--force', folder], repository));
  });
});

/**
 * A project whose hooks run the given build: the repository's `harness.config.ts`, and `@studio/harness-kit` linked to
 * the build's package folder, so the configuration loads the same build as the bin.
 */
const projectFor = Effect.fn('projectFor')(function* (repository: string, packageRoot: string, project: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.makeDirectory(path.join(project, 'node_modules', '@studio'), {
    recursive: true,
  });
  yield* fileSystem.copyFile(path.join(repository, 'harness.config.ts'), path.join(project, 'harness.config.ts'));
  yield* fileSystem.symlink(packageRoot, path.join(project, 'node_modules', '@studio', 'harness-kit'));

  return project;
});

/**
 * Builds the package at the revision, in a detached worktree in the scratch folder that uses the repository's
 * `node_modules` (so the workspace packages it depends on are the working tree's), and gives its package folder.
 */
const buildBase = Effect.fn('buildBase')(function* (repository: string, revision: string, scratch: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const checkout = yield* baseCheckout(repository, revision, path.join(scratch, 'base'));
  const basePackage = path.join(checkout, 'packages', 'harness-kit');

  yield* fileSystem.symlink(path.join(repository, 'node_modules'), path.join(checkout, 'node_modules'));
  yield* Console.error(`building ${revision} and the working tree...`);
  yield* run('npm', ['run', '-s', 'build'], basePackage);

  return basePackage;
});

/**
 * Builds the package at the revision and in the working tree, and gives both builds with a project for each.
 */
export const prepareBuilds = Effect.fn('prepareBuilds')(function* (revision: string, scratch: string) {
  const path = yield* Path.Path;
  const packageRoot = path.join(import.meta.dirname, '..', '..');
  const repository = path.join(packageRoot, '..', '..');
  const basePackage = yield* buildBase(repository, revision, scratch);

  yield* run('npm', ['run', '-s', 'build'], packageRoot);

  const builds: readonly [Build, Build] = [
    {
      name: 'before',
      packageRoot: basePackage,
      project: yield* projectFor(repository, basePackage, path.join(scratch, 'before-project')),
    },
    {
      name: 'after',
      packageRoot,
      project: yield* projectFor(repository, packageRoot, path.join(scratch, 'after-project')),
    },
  ];

  return builds;
});
