import { Array, Effect, FileSystem, Function, Option, Path, pipe, Predicate, Tuple } from 'effect';

import { decodeManifestOption } from '#src/shared/model/package-manifest.ts';
import { ManifestFolderMissing } from '#src/shared/model/workspaces-failures.ts';

/**
 * The folder and each folder above it, nearest first, up to the file
 * system's root, or up to `ceiling` (itself included) where one is given.
 */
const ancestors = (from: string, path: Path.Path, ceiling: Option.Option<string>): readonly string[] => {
  const above = Array.unfold(from, (folder) => {
    const parent = path.dirname(folder);

    return pipe(
      Option.liftPredicate(parent, (candidate) => {
        return candidate !== folder && !Option.contains(ceiling, folder);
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
 * Whether a folder holds a `package.json` that declares workspaces, `workspaces: []`
 * included. A manifest that is no JSON or no manifest declares none.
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
 * Whether a folder holds a `package.json` that is no JSON or no manifest, so that nobody can say what it declares.
 */
const holdsBrokenManifest = Effect.fn('holdsBrokenManifest')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const exists = yield* holdsManifest(folder);

  if (!exists) {
    return false;
  }

  const text = yield* fileSystem.readFileString(path.join(folder, 'package.json'));

  return Option.isNone(decodeManifestOption(text));
});

/**
 * Whether a folder is the top of a git checkout: it holds a `.git`
 * entry, a folder in a clone and a file in a worktree or a submodule.
 */
const isCheckoutTop = Effect.fn('isCheckoutTop')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.exists(path.join(folder, '.git'));
});

/**
 * The folders a search went through, for the message of one that found nothing: from its start up to its last folder,
 * which is the top of the git checkout where the search met one.
 */
const searchedFolders = (start: string, end: Option.Option<string>, checkout: Option.Option<string>) => {
  const folders = Option.match(end, {
    onNone: Function.constant(`from ${start} up to the root of the file system`),
    onSome: (last) => {
      if (last === start) {
        return `in ${start}`;
      }

      return `from ${start} up to ${last}`;
    },
  });

  if (Option.isSome(checkout)) {
    return `${folders}, the root of the git repository`;
  }

  return folders;
};

/**
 * What a search looks for: the test a folder passes, and what is said of the folders where none does.
 */
interface Sought<Failure, Requirement> {
  readonly accepts: (folder: string) => Effect.Effect<boolean, Failure, Requirement>;
  readonly missing: string;
}

/**
 * The nearest folder at or above `from` that holds what is sought, failing when none does. The
 * search ends at the ceiling or at the top of the git checkout, whichever is nearer.
 */
const nearest = Effect.fn('nearest')(function* <Failure, Requirement>(from: string, ceiling: string | undefined, { accepts, missing }: Sought<Failure, Requirement>) {
  const path = yield* Path.Path;
  const start = path.resolve(from);
  const given = Option.map(Option.fromUndefinedOr(ceiling), path.resolve);
  const checkout = yield* Effect.findFirst(ancestors(start, path, given), isCheckoutTop);
  const end = Option.orElse(checkout, Function.constant(given));
  const found = yield* Effect.findFirst(ancestors(start, path, end), accepts);

  if (Option.isNone(found)) {
    return yield* ManifestFolderMissing.make({
      from,
      message: `${missing} ${searchedFolders(start, end, checkout)}`,
    });
  }

  return found.value;
});

/**
 * The nearest folder at or above `from` whose `package.json` declares workspaces.
 */
const nearestDeclaring = (from: string, ceiling: string | undefined) => {
  return nearest(from, ceiling, {
    accepts: declaresWorkspaces,
    missing: 'no package.json declares `workspaces`',
  });
};

/**
 * The nearest folder at or above `from` whose `package.json` is broken.
 */
const nearestBroken = (from: string, ceiling: string | undefined) => {
  return nearest(from, ceiling, {
    accepts: holdsBrokenManifest,
    missing: 'no package.json is broken',
  });
};

/**
 * The failure of a search for the workspaces, which names a broken `package.json` it passed: that one may declare them.
 */
const withBrokenManifest = Effect.fn('withBrokenManifest')(function* (missing: ManifestFolderMissing, ceiling: string | undefined) {
  const broken = yield* nearestBroken(missing.from, ceiling).pipe(
    Effect.asSome,
    Effect.catchTag('ManifestFolderMissing', Function.constant(Effect.succeedNone)),
  );

  return Option.match(broken, {
    onNone: Function.constant(missing),
    onSome: (folder) => {
      return ManifestFolderMissing.make({
        from: missing.from,
        message: `${missing.message}, but the one in ${folder} is broken, so what it declares is unknown`,
      });
    },
  });
});

/**
 * The repository root: the nearest folder at or above `from` whose `package.json` declares the workspaces. Code that
 * reads files of the repository starts from it, never from a count of `..` segments, so a package can move without its
 * paths breaking. The search never leaves the git checkout `from` lies in, so a worktree inside another checkout whose
 * own manifest cannot be read fails and is not taken for the one around it. Outside a checkout it climbs to the file
 * system's root. It stops sooner at `ceiling` (itself included) where one is given, so a folder above it, such as a
 * `package.json` in the system's temporary folder, is never read.
 */
export const workspaceRoot = (from: string, ceiling?: string) => {
  return nearestDeclaring(from, ceiling).pipe(
    Effect.catchTag('ManifestFolderMissing', (missing) => {
      return Effect.flatMap(withBrokenManifest(missing, ceiling), Effect.fail);
    }),
  );
};

/**
 * The root of the package a module belongs to: the nearest folder at or
 * above `from`, within its git checkout, that holds a `package.json`.
 */
export const packageRoot = (from: string, ceiling?: string) => {
  return nearest(from, ceiling, {
    accepts: holdsManifest,
    missing: 'no package.json was found',
  });
};

/**
 * The root of the repository a folder lies in: the nearest folder at or above `from` whose `package.json` declares
 * `workspaces`, else the nearest one that holds a `package.json` at all (a repository of one package). A broken
 * `package.json` comes before the nearest one: it may be the root's, so whoever reads the manifests next fails on it,
 * where a package below it would pass for the whole repository.
 */
export const repositoryRoot = (from: string, ceiling?: string) => {
  return nearestDeclaring(from, ceiling).pipe(
    Effect.catchTag('ManifestFolderMissing', () => {
      return nearestBroken(from, ceiling);
    }),
    Effect.catchTag('ManifestFolderMissing', () => {
      return packageRoot(from, ceiling);
    }),
  );
};
