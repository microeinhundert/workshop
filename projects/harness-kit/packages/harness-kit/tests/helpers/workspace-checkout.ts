import { type FileTree, temporaryDirectory, writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Path, Struct } from 'effect';

/**
 * The workspaces of a checkout: two of its own `@acme/*` packages and one outside the scope.
 */
const WORKSPACES: FileTree = {
  'apps/site/package.json': {
    name: '@acme/site',
  },
  'package.json': {
    name: 'acme',
    workspaces: ['apps/*', 'packages/*'],
  },
  'packages/eslint-stub/package.json': {
    name: 'eslint-stub',
  },
  'packages/ui/package.json': {
    name: '@acme/ui',
  },
};

/**
 * Installs the workspace at `workspace` below `checkout` as npm does: `node_modules/<name>` links to its folder.
 */
export const linkWorkspace = Effect.fnUntraced(function* (checkout: string, name: string, workspace: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const link = path.join(checkout, 'node_modules', name);

  yield* fileSystem.makeDirectory(path.dirname(link), {
    recursive: true,
  });

  yield* fileSystem.symlink(path.join(checkout, workspace), link);
});

/**
 * Writes a checkout's workspace manifests, plus the given files, below `root`, without installing them.
 */
export const writeCheckout = (root: string, files: FileTree = {}) => {
  return writeFiles(root, Struct.assign(WORKSPACES, files));
};

/**
 * A temporary checkout, removed with the scope, whose `@acme/*` workspaces are installed from itself.
 */
export const installedCheckout = Effect.gen(function* () {
  const root = yield* temporaryDirectory();

  yield* writeCheckout(root);
  yield* linkWorkspace(root, '@acme/site', 'apps/site');
  yield* linkWorkspace(root, '@acme/ui', 'packages/ui');

  return root;
});

/**
 * A temporary checkout, removed with the scope, with its workspace manifests but no `node_modules`.
 */
export const uninstalledCheckout = Effect.gen(function* () {
  const root = yield* temporaryDirectory();

  yield* writeCheckout(root);

  return root;
});

/**
 * A git worktree with no `node_modules`, inside an installed main checkout as `.claude/worktrees` puts it, with the `.git` folder of the main checkout and the
 * `.git` file of the worktree; both are removed with the scope.
 */
export const worktreeOfInstalledCheckout = Effect.gen(function* () {
  const path = yield* Path.Path;
  const main = yield* installedCheckout;
  const worktree = path.join(main, '.claude', 'worktrees', 'agent');

  yield* writeFiles(main, {
    '.git/HEAD': 'ref: refs/heads/main',
  });

  yield* writeCheckout(worktree, {
    '.git': 'gitdir: /main/.git/worktrees/agent',
  });

  return {
    main,
    worktree,
  };
});
