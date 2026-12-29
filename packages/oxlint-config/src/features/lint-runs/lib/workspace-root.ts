import { Array, Effect, FileSystem, Function, Option, Path, pipe, Schema, Tuple } from 'effect';

import { RootManifestSchema } from './root-manifest.ts';
import { ManifestFolderMissing } from './workspace-root-failures.ts';

// The repository root finder, for this package's own rules and scripts. This package lints the one that shares
// workspace discovery with every other package (`@microeinhundert/workspaces`), so it cannot depend on it (a dependency
// cycle between a package and its linter) and keeps this internal copy, which is not exported.

/**
 * Decodes the text of a `package.json` into the workspaces it declares, when it declares any.
 */
const decodeWorkspacesManifest = Schema.decodeOption(Schema.fromJsonString(RootManifestSchema));

/**
 * The folder and each folder above it, nearest first, up to the file
 * system's root, or up to `end` (itself included) where there is one.
 */
const ancestors = (from: string, path: Path.Path, end: Option.Option<string>): readonly string[] => {
  const above = Array.unfold(from, (folder) => {
    const parent = path.dirname(folder);

    return pipe(
      Option.liftPredicate(parent, (candidate) => {
        return candidate !== folder && !Option.contains(end, folder);
      }),
      Option.map((next) => {
        return Tuple.make(next, next);
      }),
    );
  });

  return [from, ...above];
};

/**
 * Whether a folder holds a `package.json` that declares workspaces.
 */
const declaresWorkspaces = Effect.fn('declaresWorkspaces')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const manifest = path.join(folder, 'package.json');
  const exists = yield* fileSystem.exists(manifest);

  if (!exists) {
    return false;
  }

  const text = yield* fileSystem.readFileString(manifest);

  return Option.isSome(decodeWorkspacesManifest(text));
});

/**
 * Whether a folder is the top of a git checkout: it holds a `.git` entry, a folder in a clone and a file in a worktree.
 */
const isCheckoutTop = Effect.fn('isCheckoutTop')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.exists(path.join(folder, '.git'));
});

/**
 * The repository root: the nearest folder at or above `from` whose `package.json` declares the workspaces. Code that
 * reads files of the repository starts from it, never from a count of `..` segments, so a package can move without its
 * paths breaking. The search never leaves the git checkout `from` lies in, so a worktree inside another checkout whose
 * own manifest cannot be read fails and is not taken for the one around it.
 */
export const workspaceRoot = Effect.fn('workspaceRoot')(function* (from: string) {
  const path = yield* Path.Path;
  const start = path.resolve(from);
  const checkout = yield* Effect.findFirst(ancestors(start, path, Option.none()), isCheckoutTop);
  const found = yield* Effect.findFirst(ancestors(start, path, checkout), declaresWorkspaces);

  if (Option.isNone(found)) {
    const limit = Option.match(checkout, {
      onNone: Function.constant(' up to the root of the file system'),
      onSome: (folder) => {
        return ` up to ${folder}`;
      },
    });

    return yield* ManifestFolderMissing.make({
      from,
      message: `no valid package.json declares \`workspaces\` from ${start}${limit}`,
    });
  }

  return found.value;
});
