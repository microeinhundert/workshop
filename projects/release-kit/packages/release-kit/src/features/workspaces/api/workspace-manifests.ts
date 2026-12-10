import { Array, Effect, FileSystem, Function, Option, Path, pipe, Predicate, Schema, String } from 'effect';

import { type PackageManifest, PackageManifestSchema, type Workspace, workspaceGlobs } from '#src/features/workspaces/model/package-manifest.ts';
import { WorkspaceNotFound } from '#src/features/workspaces/model/workspace-failures.ts';

/**
 * Decodes the text of a `package.json`.
 */
const decodeManifest = Schema.decodeEffect(Schema.fromJsonString(PackageManifestSchema));

/**
 * The end of a manifest's path below the root, which leaves the workspace's folder when removed.
 */
const MANIFEST_SUFFIX = /\/package\.json$/u;

/**
 * The start of a workspace glob that takes the folders it names out of those the other globs name.
 */
const NEGATION = '!';

/**
 * The manifest in a folder, none where the folder holds no `package.json`; one that cannot be read or decoded fails,
 * naming the file.
 */
const manifestIn = Effect.fn('manifestIn')(
  function* (folder: string) {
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
  },
  Effect.mapError((error) => {
    return WorkspaceNotFound.make({
      fix: 'Make every `package.json` of the repository valid JSON with a string `name`, `version` and `repository`.',
      message: `A package manifest of the repository could not be read: ${error.message}.`,
    });
  }),
);

/**
 * Whether a manifest declares workspaces, which makes its folder a repository root.
 */
const declaresWorkspaces = (manifest: PackageManifest) => {
  return Array.isReadonlyArrayNonEmpty(workspaceGlobs(manifest));
};

/**
 * The repository root above a folder: the nearest folder, the given one included, whose `package.json` declares
 * `workspaces`, else the nearest one that holds a `package.json` at all (a repository of one package).
 */
const repositoryRoot = Effect.fn('repositoryRoot')(function* (folder: string, nearest: Option.Option<string>): Effect.fn.Return<Option.Option<string>, WorkspaceNotFound, FileSystem.FileSystem | Path.Path> {
  const path = yield* Path.Path;
  const manifest = yield* manifestIn(folder);
  const parent = path.dirname(folder);

  if (Option.exists(manifest, declaresWorkspaces)) {
    return Option.some(folder);
  }

  const seen = Option.orElse(nearest, () => {
    return Option.as(manifest, folder);
  });

  if (parent === folder) {
    return seen;
  }

  return yield* repositoryRoot(parent, seen);
});

/**
 * The repository root at or above a folder, which must hold one, read from the root manifest alone.
 */
export const rootOf = Effect.fn('rootOf')(function* (folder: string) {
  const found = yield* repositoryRoot(folder, Option.none());

  return yield* Effect.fromOption(found, () => {
    return WorkspaceNotFound.make({
      fix: `Run release-kit in a repository whose root holds a \`package.json\`, with ${folder} inside it.`,
      message: `No \`package.json\` was found in ${folder} or any folder above it.`,
    });
  });
});

/**
 * The folders, relative to the root, that the root manifest's workspace globs name and that hold a `package.json`,
 * leaving out those a negated glob (`!packages/sandbox`) names.
 */
const globbedFolders = Effect.fn('globbedFolders')(
  function* (root: string, globs: readonly string[]) {
    const fileSystem = yield* FileSystem.FileSystem;
    const negated = Array.filter(globs, String.startsWith(NEGATION));
    const included = Array.filter(globs, Predicate.not(String.startsWith(NEGATION)));

    const manifests = yield* Effect.forEach(
      included,
      (glob) => {
        return fileSystem.glob([`${glob}/package.json`, ...negated], {
          root,
        });
      },
      {
        concurrency: 'unbounded',
      },
    );

    return pipe(manifests, Array.flatten, Array.map(String.replace(MANIFEST_SUFFIX, '')), Array.dedupe, Array.sort(String.Order));
  },
  Effect.mapError((error) => {
    return WorkspaceNotFound.make({
      fix: "Make the root manifest's `workspaces` globs name folders the repository has, readable by the user running release-kit.",
      message: `The repository's workspace folders could not be listed: ${error.message}.`,
    });
  }),
);

/**
 * The workspace folders of a repository, relative to its root: those its root manifest's `workspaces` globs name, or the
 * root itself (`.`) where it declares none.
 */
const workspaceFolders = Effect.fn('workspaceFolders')(function* (root: string) {
  const rootManifest = yield* manifestIn(root);

  const globs = Option.match(rootManifest, {
    onNone: Function.constant([]),
    onSome: workspaceGlobs,
  });

  if (!Array.isReadonlyArrayNonEmpty(globs)) {
    return ['.'];
  }

  return yield* globbedFolders(root, globs);
});

/**
 * The workspace in a folder below the root, read from its manifest; one without a name is left out.
 */
const workspaceIn = Effect.fn('workspaceIn')(function* (root: string, folder: string) {
  const path = yield* Path.Path;
  const manifest = yield* manifestIn(path.join(root, folder));

  return Option.flatMap(manifest, (found) => {
    return Option.map(Option.fromUndefinedOr(found.name), (name): Workspace => {
      return {
        folder,
        manifest: found,
        name,
      };
    });
  });
});

/**
 * The repository a folder lies in, read from its manifests: its root (`repositoryRoot`) and its workspaces, those the
 * root manifest's `workspaces` globs name, or the root package alone where it declares none.
 */
export const folderRepository = Effect.fn('folderRepository')(function* (folder: string) {
  const root = yield* rootOf(folder);
  const folders = yield* workspaceFolders(root);

  const workspaces = yield* Effect.forEach(
    folders,
    (workspaceFolder) => {
      return workspaceIn(root, workspaceFolder);
    },
    {
      concurrency: 'unbounded',
    },
  );

  return {
    root,
    workspaces: Array.getSomes(workspaces),
  };
});

/**
 * The repository a configuration file lies in (`folderRepository` of its folder).
 */
export const repositoryWorkspaces = Effect.fn('repositoryWorkspaces')(function* (configFile: string) {
  const path = yield* Path.Path;

  return yield* folderRepository(path.dirname(configFile));
});
