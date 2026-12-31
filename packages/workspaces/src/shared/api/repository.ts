import { existsWhenReadable } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Function, Option, Path, PathFilter, pipe, Predicate, String } from 'effect';

import { repositoryRoot } from '#src/shared/api/repository-root.ts';
import { type ManifestGlobs, manifestGlobs, outsideGlob, workspaceGlobs } from '#src/shared/lib/workspace-globs.ts';
import { decodeManifest, decodeWorkspaceManifest, type PackageManifest } from '#src/shared/model/package-manifest.ts';
import type { Repository, Workspace } from '#src/shared/model/workspace.ts';
import { ManifestFolderMissing, WorkspaceGlobInvalid } from '#src/shared/model/workspaces-failures.ts';

/**
 * The end of a manifest's path below the root, which leaves the workspace's folder when removed.
 */
const MANIFEST_SUFFIX = /\/package\.json$/u;

/**
 * The end of a manifest glob whose folders are looked for in its place: a glob with the manifest's name lists every
 * folder it matches, so that a cached task would run again for each `dist/` that appears in another workspace. After
 * `**` it stays, since every nested folder would match without it.
 */
const FOLDER_GLOB_SUFFIX = /(?<!\*\*)\/package\.json$/u;

/**
 * The manifest in a folder, none where the folder holds no `package.json`; one that cannot be read or decoded fails.
 */
const manifestIn = Effect.fn('manifestIn')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(folder, 'package.json');
  const exists = yield* fileSystem.exists(file);

  if (!exists) {
    return Option.none<PackageManifest>();
  }

  const text = yield* fileSystem.readFileString(file);
  const manifest = yield* decodeManifest(text);

  return Option.some(manifest);
});

/**
 * How the workspaces are read: what becomes of a workspace manifest without a name, which `fail` reports as a schema
 * error, so a mistake is named, and `drop` leaves out, for a tool that runs on repositories it does not own.
 */
export interface ReadOptions {
  /**
   * The topmost folder the repository root is looked for in (itself included), so no folder above it is read; without
   * one the search ends at the top of the git checkout, or outside a checkout at the file system's root.
   */
  readonly ceiling?: string;
  readonly nameless: 'drop' | 'fail';
}

/**
 * The options a read takes when it is given none: a nameless manifest fails.
 */
const DEFAULT_OPTIONS: ReadOptions = {
  nameless: 'fail',
};

/**
 * The workspace a manifest's text makes of a folder: under `drop` none for a manifest without a name, else a manifest
 * that cannot be decoded, one without a name included, fails.
 */
const workspaceOf = Effect.fn('workspaceOf')(function* (location: Pick<Workspace, 'directory' | 'folder'>, text: string, options: ReadOptions) {
  if (options.nameless !== 'drop') {
    const strict = yield* decodeWorkspaceManifest(text);

    return Option.some<Workspace>({
      ...location,
      manifest: strict,
      name: strict.name,
    });
  }

  const manifest = yield* decodeManifest(text);

  return Option.map(Option.fromUndefinedOr(manifest.name), (name): Workspace => {
    return {
      ...location,
      manifest,
      name,
    };
  });
});

/**
 * The workspace in a folder below the root, read from its
 * manifest once; none for a folder without a manifest or a file.
 */
const workspaceIn = Effect.fn('workspaceIn')(function* (root: string, folder: string, options: ReadOptions) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const directory = path.join(root, folder);
  const file = path.join(directory, 'package.json');
  const exists = yield* existsWhenReadable(fileSystem.exists(file));

  if (!exists) {
    return Option.none<Workspace>();
  }

  const text = yield* fileSystem.readFileString(file);

  return yield* workspaceOf(
    {
      directory,
      folder,
    },
    text,
    options,
  );
});

/**
 * Succeeds when no glob reaches outside the root, else fails with the first that does.
 */
const insideRoot = (root: string, globs: readonly string[]) => {
  return Option.match(outsideGlob(globs), {
    onNone: Function.constant(Effect.void),
    onSome: (glob) => {
      return WorkspaceGlobInvalid.make({
        glob,
        message: `the workspace glob ${glob} reaches outside the repository root ${root}; a glob is relative to the root and has no \`..\` segment`,
      });
    },
  });
};

/**
 * The folders the manifest globs match, sorted, each once, those without a manifest
 * included. The globs look for folders, so a `!` rule that names a manifest, or what a
 * folder holds, says nothing to them and is asked of each folder's manifest after.
 */
const foldersMatching = Effect.fn('foldersMatching')(function* (root: string, { exclude, include }: ManifestGlobs) {
  const fileSystem = yield* FileSystem.FileSystem;
  const excluded = PathFilter.fromInput(exclude);

  const found = yield* Effect.forEach(
    include,
    (glob) => {
      return fileSystem.glob([String.replace(glob, FOLDER_GLOB_SUFFIX, ''), ...exclude], {
        root,
      });
    },
    {
      concurrency: 'unbounded',
    },
  );

  return pipe(
    found,
    Array.flatten,
    Array.map(String.replace(MANIFEST_SUFFIX, '')),
    Array.dedupe,
    Array.filter((folder) => {
      return !PathFilter.excludes(excluded, `${folder}/package.json`);
    }),
    Array.sort(String.Order),
  );
});

/**
 * The workspaces whose manifests the globs match, below the root: `include` names
 * manifests (`packages/*\/package.json`) and `exclude` holds the `!` rules of
 * `FileSystem.glob`, which read nothing inside a folder they name. Sorted by folder, each
 * once; a folder without a manifest is left out, and a manifest without a name fails.
 */
export const workspacesMatching = Effect.fn('workspacesMatching')(function* (root: string, globs: ManifestGlobs, options: ReadOptions = DEFAULT_OPTIONS) {
  yield* insideRoot(root, [...globs.include, ...globs.exclude]);

  const folders = yield* foldersMatching(root, globs);

  const workspaces = yield* Effect.forEach(
    folders,
    (folder) => {
      return workspaceIn(root, folder, options);
    },
    {
      concurrency: 'unbounded',
    },
  );

  return Array.getSomes(workspaces);
});

/**
 * The workspaces the root manifest's `workspaces` globs name, none where the root has no manifest or it declares none.
 */
export const workspacesAt = Effect.fn('workspacesAt')(function* (root: string, options: ReadOptions = DEFAULT_OPTIONS) {
  const manifest = yield* manifestIn(root);

  const globs = Option.match(manifest, {
    onNone: Function.constant([]),
    onSome: workspaceGlobs,
  });

  return yield* workspacesMatching(root, manifestGlobs(globs), options);
});

/**
 * The root of the repository a folder lies in: the nearest folder at or above
 * `from` whose `package.json` declares `workspaces`, else the nearest one that
 * holds a `package.json` at all (a repository of one package), with its manifest.
 */
const rootManifest = Effect.fn('rootManifest')(function* (from: string, ceiling: string | undefined) {
  const root = yield* repositoryRoot(from, ceiling);

  const found = yield* manifestIn(root);

  const manifest = yield* Effect.fromOption(found, () => {
    return ManifestFolderMissing.make({
      from,
      message: `the package.json of ${root} was removed while it was read`,
    });
  });

  return {
    manifest,
    root,
  };
});

/**
 * A repository root with its manifest.
 */
interface RootManifest {
  readonly manifest: PackageManifest;
  readonly root: string;
}

/**
 * The workspaces of a repository whose root manifest declares the globs: those the globs name, or the root package
 * alone where it declares none (none where it has no name either).
 */
const workspacesOf = Effect.fn('workspacesOf')(function* ({ manifest, root }: RootManifest, options: ReadOptions) {
  const globs = workspaceGlobs(manifest);

  if (Array.isReadonlyArrayNonEmpty(globs)) {
    return yield* workspacesMatching(root, manifestGlobs(globs), options);
  }

  const { name } = manifest;

  if (Predicate.isUndefined(name)) {
    return [];
  }

  const own: Workspace = {
    directory: root,
    folder: '.',
    manifest,
    name,
  };

  return [own];
});

/**
 * The repository a folder lies in, read from its manifests: its root (`rootManifest`) and its
 * workspaces, those the root manifest's globs name, or the root package alone where it
 * declares none. It fails with `ManifestFolderMissing` where no folder above holds a manifest,
 * and with the platform's error or a schema error where a manifest cannot be read or decoded.
 */
export const repositoryAt = Effect.fn('repositoryAt')(function* (from: string, options: ReadOptions = DEFAULT_OPTIONS) {
  const { manifest, root } = yield* rootManifest(from, options.ceiling);
  const globs = workspaceGlobs(manifest);

  const workspaces = yield* workspacesOf(
    {
      manifest,
      root,
    },
    options,
  );

  const repository: Repository = {
    globs,
    manifest,
    root,
    workspaces,
  };

  return repository;
});
