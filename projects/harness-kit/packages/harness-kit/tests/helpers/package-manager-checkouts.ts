import { LookupTable } from '@microeinhundert/effect-kit';
import { type FileTree, temporaryDirectory, writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Path, Struct } from 'effect';

import type { SupportedPackageManager } from '#src/features/package-manager/model/package-manager-layout.ts';

/**
 * The lockfile each package manager writes, with content enough to be told apart; no install ever reads them.
 */
const LOCKFILES = LookupTable.make<SupportedPackageManager, FileTree>({
  bun: {
    'bun.lock': '{ "lockfileVersion": 1, "workspaces": {} }\n',
  },
  npm: {
    'package-lock.json': {
      lockfileVersion: 3,
      name: 'fixture',
    },
  },
  pnpm: {
    'pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
  },
});

/**
 * Writes a checkout of the given package manager below `root`: a `package.json` and the manager's lockfile, plus the
 * given files.
 */
export const writeManagerCheckout = (root: string, manager: SupportedPackageManager, files: FileTree = {}) => {
  return writeFiles(
    root,
    Struct.assign(
      {
        'package.json': {
          name: 'fixture',
        },
        ...LOCKFILES.get(manager),
      },
      files,
    ),
  );
};

/**
 * A temporary checkout of the given package manager, removed with the scope: a `package.json` and the manager's
 * lockfile, plus the given files; nothing is installed.
 */
export const managerCheckout = Effect.fnUntraced(function* (manager: SupportedPackageManager, files: FileTree = {}) {
  const root = yield* temporaryDirectory();

  yield* writeManagerCheckout(root, manager, files);

  return root;
});

/**
 * Links `target` (a folder relative to the checkout) into pnpm's hidden module folder as `name`, as pnpm hoists every
 * package of a checkout into `node_modules/.pnpm/node_modules`: a symbolic link to its folder.
 */
export const linkIntoPnpmStore = Effect.fnUntraced(function* (checkout: string, name: string, target: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const link = path.join(checkout, 'node_modules', '.pnpm', 'node_modules', name);

  yield* fileSystem.makeDirectory(path.dirname(link), {
    recursive: true,
  });

  yield* fileSystem.symlink(path.join(checkout, target), link);
});

/**
 * Writes an executable shell script at `file`, relative to the checkout.
 */
export const installScript = Effect.fnUntraced(function* (checkout: string, file: string, script: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* writeFiles(checkout, {
    [file]: script,
  });

  yield* fileSystem.chmod(path.join(checkout, file), 0o755);
});
