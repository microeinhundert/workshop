import { PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import { gitRunWithin } from '@microeinhundert/git';
import { git, hermeticGit } from '@microeinhundert/git/testing';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { repositoryRoot } from '@microeinhundert/workspaces';
import { Duration, Effect, FileSystem, Path } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * How long one process of these suites may take on a machine that may be busy: under the 30 seconds a case has
 * (`vite.config.ts`), so one that hangs early in its case is named in the failure.
 */
export const DEADLINE = Duration.seconds(20);

/**
 * The files the hook consists of, by their paths from the root:
 * the hook itself, and the script an install switches it on with.
 */
const HOOK_FILES: readonly string[] = ['.githooks/commit-msg', 'scripts/switch-on-hooks.sh'];

/**
 * Variables a process runs with beside the inherited ones.
 */
type Environment = { readonly [Name in string]: string };

/**
 * A repository with one project, installed, whose one commit is from before the hook.
 */
export const repositoryBeforeHook = Effect.gen(function* () {
  const root = yield* temporaryDirectory({
    '.gitignore': 'node_modules\n',
    'node_modules/.keep': '',
    'package.json': {
      workspaces: ['projects/*/packages/*'],
    },
    'projects/widgets/AGENTS.md': '# Widgets\n',
  });

  yield* git(root, ['init', '--quiet']);
  yield* git(root, ['add', '--all']);
  yield* git(root, ['commit', '--quiet', '--message', 'Start']);

  return root;
});

/**
 * Commits this repository's hook on top of a repository, with a link to this package, whose command the hook runs.
 */
export const addHook = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const source = yield* repositoryRoot(import.meta.dirname);

  yield* Effect.forEach(
    HOOK_FILES,
    (file) => {
      const target = path.join(root, file);

      return Effect.andThen(
        fileSystem.makeDirectory(path.dirname(target), {
          recursive: true,
        }),
        fileSystem.copyFile(path.join(source, file), target),
      );
    },
    {
      concurrency: 'unbounded',
      discard: true,
    },
  );

  yield* fileSystem.makeDirectory(path.join(root, 'packages'));
  yield* fileSystem.symlink(path.join(source, 'packages/repository-checks'), path.join(root, 'packages/repository-checks'));
  yield* git(root, ['add', '--all']);
  yield* git(root, ['commit', '--quiet', '--message', 'Add the hook']);
});

/**
 * Runs the script an install switches the hook on with, in a folder of a repository and
 * outside CI unless the variables say otherwise, and gives how it ended and what it wrote.
 */
export const switchOn = (folder: string, environment: Environment = {}) => {
  return hermeticGit(
    runBoundedProcess(
      ChildProcess.make('sh', ['scripts/switch-on-hooks.sh'], {
        cwd: folder,
        env: {
          CI: '',
          ...environment,
        },
        extendEnv: true,
        forceKillAfter: PROCESS_GRACE,
        stdin: 'ignore',
      }),
      DEADLINE,
    ),
  );
};

/**
 * A repository that holds the hook, with it switched on.
 */
export const hookedRepository = Effect.gen(function* () {
  const root = yield* repositoryBeforeHook;

  yield* addHook(root);
  yield* switchOn(root);

  return root;
});

/**
 * Runs `git commit` with the given arguments in a checkout where nothing has to have changed, and gives what git and
 * the hook wrote to standard error, whether git refused, and the subject of the newest commit after it.
 */
export const commit = Effect.fnUntraced(function* (checkout: string, args: readonly string[], environment: Environment = {}) {
  const run = yield* hermeticGit(
    gitRunWithin(checkout, ['commit', '--quiet', '--allow-empty', ...args], {
      deadline: DEADLINE,
      environment,
    }),
  );

  const newest = yield* git(checkout, ['log', '-1', '--format=%s']);

  return {
    isRefused: run.exitCode !== 0,
    newest,
    stderr: run.stderr,
  };
});
