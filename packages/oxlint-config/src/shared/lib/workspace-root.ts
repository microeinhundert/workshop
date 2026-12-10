import { Array, Effect, FileSystem, Option, Path, pipe, Schema, Tuple } from 'effect';

import { RootManifestSchema } from './root-manifest.ts';
import { ManifestFolderMissing } from './workspace-root-failures.ts';

// The repository root finder, for this package's own rules and scripts. This package lints the one that shares workspace
// discovery with every other package (`@microeinhundert/workspaces`), so it cannot depend on it (a dependency cycle
// between a package and its linter) and keeps this internal copy, which is not exported.

/**
 * Decodes the text of a `package.json` into the workspaces it declares, when it declares any.
 */
const decodeWorkspacesManifest = Schema.decodeOption(Schema.fromJsonString(RootManifestSchema));

/**
 * The folder and each folder above it, nearest first, up to the file system's root.
 */
const ancestors = (from: string, path: Path.Path): readonly string[] => {
  const above = Array.unfold(from, (folder) => {
    const parent = path.dirname(folder);

    return pipe(
      Option.liftPredicate(parent, (candidate) => {
        return candidate !== folder;
      }),
      Option.map((next) => {
        return Tuple.make(next, next);
      }),
    );
  });

  return [from, ...above];
};

/**
 * Whether a folder holds a `package.json`.
 */
const holdsManifest = Effect.fn('holdsManifest')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.exists(path.join(folder, 'package.json'));
});

/**
 * Whether a folder holds a `package.json` that declares workspaces.
 */
const declaresWorkspaces = Effect.fn('declaresWorkspaces')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const exists = yield* holdsManifest(folder);

  if (!exists) {
    return false;
  }

  const text = yield* fileSystem.readFileString(path.join(folder, 'package.json'));

  return Option.isSome(decodeWorkspacesManifest(text));
});

/**
 * The nearest folder at or above `from` that a test accepts, failing when none does.
 */
const nearest = Effect.fn('nearest')(function* <Failure, Requirement>(from: string, accepts: (folder: string) => Effect.Effect<boolean, Failure, Requirement>) {
  const path = yield* Path.Path;
  const found = yield* Effect.findFirst(ancestors(path.resolve(from), path), accepts);

  if (Option.isNone(found)) {
    return yield* ManifestFolderMissing.make({
      from,
      message: `no folder at or above ${from} holds the package.json looked for`,
    });
  }

  return found.value;
});

/**
 * The repository root: the nearest folder at or above `from` whose `package.json` declares the workspaces. Code that
 * reads files of the repository starts from it, never from a count of `..` segments, so a package can move without its
 * paths breaking.
 */
export const workspaceRoot = (from: string) => {
  return nearest(from, declaresWorkspaces);
};

/**
 * The root of the package a module belongs to: the nearest folder at or above `from` that holds a `package.json`.
 */
export const packageRoot = (from: string) => {
  return nearest(from, holdsManifest);
};
