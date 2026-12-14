import { runProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { gitStdout } from '@microeinhundert/git';
import { workspaceRoot } from '@microeinhundert/workspaces';
import { Array, Console, Duration, Effect, FileSystem, Path } from 'effect';
import { ChildProcess } from 'effect/process';

import { linkConfigImports } from '../test/config-imports.ts';
import { MeasurementFailed } from './measurement-failures.ts';
import { BuildSource, labelOf, type MeasurementRequest } from './measurement-request.ts';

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
      forceKillAfter: WRITE_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(
    Effect.mapError((error) => {
      return MeasurementFailed.make({
        cause: error,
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
 * How long adding or removing a worktree may take.
 */
const WORKTREE_DEADLINE = Duration.minutes(2);

/**
 * Runs a git command that changes the repository's worktrees and fails unless it exits 0, naming it and its standard
 * error.
 */
const worktreeGit = (repository: string, args: readonly string[]) => {
  return gitStdout(repository, args, WORKTREE_DEADLINE).pipe(
    Effect.mapError((error) => {
      return MeasurementFailed.make({
        cause: error,
        message: error.message,
      });
    }),
  );
};

/**
 * A detached worktree of the repository at the given revision in the given folder, removed with the scope; a removal
 * that fails leaves the worktree registered, which the measurement says, with how to clear it, without failing.
 */
const checkoutAt = Effect.fn('checkoutAt')(function* (repository: string, revision: string, folder: string) {
  return yield* Effect.acquireRelease(Effect.as(worktreeGit(repository, ['worktree', 'add', '--detach', folder, revision]), folder), () => {
    return worktreeGit(repository, ['worktree', 'remove', '--force', folder]).pipe(
      Effect.asVoid,
      Effect.catch((error) => {
        return Console.error(`The worktree ${folder} could not be removed, so git still lists it; run \`git worktree prune\` to clear it.\n${error.message}`);
      }),
    );
  });
});

/**
 * A project whose hooks run the given build: the repository's `harness.config.ts`, `@microeinhundert/harness-kit`
 * linked to the build's package folder, so the configuration loads the same build as the bin, and the packages
 * the configuration imports beside it linked to the repository's.
 */
const projectFor = Effect.fn('projectFor')(function* (repository: string, packageRoot: string, project: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.makeDirectory(path.join(project, 'node_modules', '@microeinhundert'), {
    recursive: true,
  });
  yield* fileSystem.copyFile(path.join(repository, 'harness.config.ts'), path.join(project, 'harness.config.ts'));
  yield* fileSystem.symlink(packageRoot, path.join(project, 'node_modules', '@microeinhundert', 'harness-kit'));
  yield* linkConfigImports(repository, project);

  return project;
});

/**
 * Where the measurement works: the package folder of the working tree, the repository it is in and the scratch folder
 * the builds and their projects go to.
 */
interface Workspace {
  readonly packageRoot: string;
  readonly repository: string;
  readonly scratch: string;
}

/**
 * Builds the package at the revision, in a detached worktree in the scratch folder that uses the repository's
 * `node_modules` (so the workspace packages it depends on are the working tree's), and gives its package folder.
 */
const builtAtRevision = Effect.fn('builtAtRevision')(function* (workspace: Workspace, revision: string, name: Build['name']) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const checkout = yield* checkoutAt(workspace.repository, revision, path.join(workspace.scratch, `${name}-checkout`));
  const packageRoot = path.join(checkout, 'packages', 'harness-kit');

  yield* fileSystem.symlink(path.join(workspace.repository, 'node_modules'), path.join(checkout, 'node_modules'));
  yield* run('npm', ['run', '-s', 'build'], packageRoot);

  return packageRoot;
});

/**
 * A package folder in the scratch folder for a `dist` folder built already, which runs it as it is: the working tree's
 * `package.json`, whose exports a configuration's import of `@microeinhundert/harness-kit` resolves through, and `dist`
 * linked to the folder.
 */
const packageOfDist = Effect.fn('packageOfDist')(function* (workspace: Workspace, folder: string, name: Build['name']) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const packageRoot = path.join(workspace.scratch, `${name}-package`);

  yield* fileSystem.makeDirectory(packageRoot, {
    recursive: true,
  });
  yield* fileSystem.copyFile(path.join(workspace.packageRoot, 'package.json'), path.join(packageRoot, 'package.json'));
  yield* fileSystem.symlink(folder, path.join(packageRoot, 'dist'));

  return packageRoot;
});

/**
 * The package folder of one build: built at its revision, the given `dist` folder as it is, or the working tree built.
 */
const packageFor = (workspace: Workspace, source: BuildSource, name: Build['name']) => {
  return BuildSource.$match(source, {
    DistFolder: ({ folder }) => {
      return packageOfDist(workspace, folder, name);
    },
    Revision: ({ revision }) => {
      return builtAtRevision(workspace, revision, name);
    },
    WorkingTree: () => {
      return Effect.as(run('npm', ['run', '-s', 'build'], workspace.packageRoot), workspace.packageRoot);
    },
  });
};

/**
 * One build the measurement compares, with a project of its own in the scratch folder.
 */
const prepareBuild = Effect.fn('prepareBuild')(function* (workspace: Workspace, source: BuildSource, name: Build['name']) {
  const path = yield* Path.Path;

  yield* Console.error(`preparing the ${name} build: ${labelOf(source)}...`);

  const packageRoot = yield* packageFor(workspace, source, name);

  const build: Build = {
    name,
    packageRoot,
    project: yield* projectFor(workspace.repository, packageRoot, path.join(workspace.scratch, `${name}-project`)),
  };

  return build;
});

/**
 * Prepares both builds the request compares, the one before the change first, each with a project in the scratch
 * folder: a revision is built in a detached worktree, the working tree in place, and a built `dist` folder runs as it
 * is.
 */
export const prepareBuilds = Effect.fn('prepareBuilds')(function* (request: MeasurementRequest, scratch: string) {
  const path = yield* Path.Path;
  const packageRoot = path.join(import.meta.dirname, '..', '..');

  const repository = yield* workspaceRoot(packageRoot);

  const workspace: Workspace = {
    packageRoot,
    repository,
    scratch,
  };

  const builds: readonly [Build, Build] = [yield* prepareBuild(workspace, request.before, 'before'), yield* prepareBuild(workspace, request.after, 'after')];

  return builds;
});
