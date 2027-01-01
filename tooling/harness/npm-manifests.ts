import { Array, Effect, FileSystem, Function, Option, Path, PathFilter, pipe, type PlatformError, Record, Result, Schema, String, Struct } from '@microeinhundert/harness-kit/effect';

/**
 * The file npm reads a package's scripts from.
 */
const MANIFEST = 'package.json';

/**
 * What a `package.json` says of scripts: its own, by name, and the patterns of the folders of its workspaces.
 */
const ManifestSchema = Schema.Struct({
  scripts: Schema.JsonObject.pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))),
  workspaces: Schema.Array(Schema.String).pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
});

/**
 * Reads a manifest from its text; none for a text that is no JSON, or holds scripts or workspaces in another form.
 */
const decodeManifest = Schema.decodeOption(Schema.fromJsonString(ManifestSchema));

/**
 * What a look at files gives; none where a path of it is missing, may not be read, or is not the kind of entry the look
 * reads (a file read as a folder, a folder read as a file, a link that loops). Any other failure stays one, which the
 * kit logs (as `absentWhenUnreadable` of `@microeinhundert/effect-kit` does, but that it dies of it).
 */
const absentWhenUnreadable = <Value, Context>(look: Effect.Effect<Value, PlatformError.PlatformError, Context>) => {
  return look.pipe(
    Effect.asSome,
    Effect.catchReasons('PlatformError', {
      BadResource: Function.constant(Effect.succeedNone),
      NotFound: Function.constant(Effect.succeedNone),
      PermissionDenied: Function.constant(Effect.succeedNone),
    }),
  );
};

/**
 * The manifest in a folder; none where there is none, or one that cannot be read as such.
 */
const manifestIn = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* absentWhenUnreadable(fileSystem.readFileString(path.join(folder, MANIFEST)));

  return Option.flatMap(text, decodeManifest);
});

/**
 * The names of the scripts the manifest in a folder lists; none where no manifest can be read there.
 */
export const scriptsIn = (folder: string) => {
  return Effect.map(
    manifestIn(folder),
    Option.map(({ scripts }) => {
      return Record.keys(scripts);
    }),
  );
};

/**
 * A folder and every folder above it, the nearest first.
 */
const foldersUpFrom = (path: Path.Path, folder: string) => {
  return Array.unfold(
    Option.some(folder),
    Option.map((at) => {
      const above = path.dirname(at);

      return [at, above === at ? Option.none<string>() : Option.some(above)];
    }),
  );
};

/**
 * The nearest folder, from one up, that holds a manifest or a `node_modules`; none where the folder is not there.
 */
const nearestPackage = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  if (!(yield* fileSystem.exists(folder))) {
    return Option.none<string>();
  }

  return yield* Effect.findFirst(foldersUpFrom(path, folder), (at) => {
    return Effect.map(
      Effect.findFirst([MANIFEST, 'node_modules'], (name) => {
        return fileSystem.exists(path.join(at, name));
      }),
      Option.isSome,
    );
  });
});

/**
 * The folder whose scripts npm runs when it is started in a folder ({@link nearestPackage}). None where the folder is
 * not there, is a file or may not be entered: no command starts in it, so the folders above it do not count.
 */
export const packageFolderFrom = (folder: string) => {
  return Effect.map(absentWhenUnreadable(nearestPackage(folder)), Option.flatten);
};

/**
 * The patterns of the workspaces' folders that the manifest in a folder
 * names, with that folder, as a success; a failure where it names none.
 */
const workspacesIn = (folder: string) => {
  return Effect.map(manifestIn(folder), (manifest) => {
    return pipe(
      manifest,
      Option.map(Struct.get('workspaces')),
      Option.filter(Array.isReadonlyArrayNonEmpty),
      Option.map((patterns) => {
        return {
          patterns,
          root: folder,
        };
      }),
      Result.fromOption(Function.constVoid),
    );
  });
};

/**
 * The start of a workspace pattern that npm drops, since every one is seen from the root (`./packages/*`,
 * `/packages/*`), behind the `!` of one that takes folders out as its one capture.
 */
const FROM_ROOT = /^(!?)\.?\/+/u;

/**
 * Whether a search below a folder takes a pattern: one that leaves the
 * folder in any of its forms (`../a`, `{a,../b}`) is refused by a throw.
 */
const isSearchable = (pattern: string) => {
  return Result.isSuccess(
    Result.try(() => {
      return PathFilter.fromInput(pattern);
    }),
  );
};

/**
 * The manifests of the workspaces that patterns name, as a selection of files below the root. Like npm it takes no
 * installed package for a workspace, and it leaves out a pattern that leaves the root.
 */
const workspaceManifests = (patterns: readonly string[]) => {
  const manifests = Array.filterMap(patterns, (written) => {
    const folder = pipe(written, String.replace(FROM_ROOT, '$1'));

    return Result.liftPredicate(`${folder}/${MANIFEST}`, isSearchable, Function.constVoid);
  });

  return PathFilter.select([...manifests, '!**/node_modules']);
};

/**
 * The folders of the npm workspaces the patterns name below a root, and the
 * root itself; the root alone where a folder the patterns name may not be read.
 */
const packageFolders = Effect.fnUntraced(function* (root: string, patterns: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const manifests = yield* absentWhenUnreadable(
    fileSystem.glob(workspaceManifests(patterns), {
      root,
    }),
  );

  return Array.map([MANIFEST, ...Option.getOrElse(manifests, Array.empty<string>)], (manifest) => {
    return path.join(root, path.dirname(manifest));
  });
});

/**
 * The names of every script of the npm workspaces a folder lies among,
 * those of their root with them; empty for a folder that lies among none.
 */
export const repositoryScripts = Effect.fnUntraced(function* (folder: string) {
  const path = yield* Path.Path;
  const workspaces = yield* Effect.findFirstFilter(foldersUpFrom(path, folder), workspacesIn);

  if (Option.isNone(workspaces)) {
    return Array.empty<string>();
  }

  const folders = yield* packageFolders(workspaces.value.root, workspaces.value.patterns);

  const scripts = yield* Effect.forEach(folders, scriptsIn, {
    concurrency: 'unbounded',
  });

  return Array.flatten(Array.getSomes(scripts));
});
