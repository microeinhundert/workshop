import { Array, Effect, FileSystem, Option, Path, pipe, Predicate, Tuple } from 'effect';

import { decodeManifestOption } from '#src/shared/model/package-manifest.ts';
import { ManifestFolderMissing } from '#src/shared/model/workspaces-failures.ts';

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
 * Whether a folder holds a `package.json` that declares workspaces, `workspaces: []` included. A manifest that is no
 * JSON or no manifest declares none.
 */
const declaresWorkspaces = Effect.fn('declaresWorkspaces')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const exists = yield* holdsManifest(folder);

  if (!exists) {
    return false;
  }

  const text = yield* fileSystem.readFileString(path.join(folder, 'package.json'));

  return Option.exists(decodeManifestOption(text), (manifest) => {
    return Predicate.isNotUndefined(manifest.workspaces);
  });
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

/**
 * The root of the repository a folder lies in: the nearest folder at or above `from` whose `package.json` declares
 * `workspaces`, else the nearest one that holds a `package.json` at all (a repository of one package).
 */
export const repositoryRoot = (from: string) => {
  return workspaceRoot(from).pipe(
    Effect.catchTag('ManifestFolderMissing', () => {
      return packageRoot(from);
    }),
  );
};
