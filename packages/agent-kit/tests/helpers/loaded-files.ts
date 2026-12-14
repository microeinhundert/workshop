import type { PackageManifest, Repository, Workspace } from '@microeinhundert/workspaces';
import { Array, Effect, FileSystem, Function, Option, Order, Path, pipe, type PlatformError, Predicate, Record, Schema, String } from 'effect';

import { ImportNotFollowed } from '#tests/helpers/loaded-files-failures.ts';
import { loadedSpecifiers, unreadImports } from '#tests/helpers/module-imports.ts';

/**
 * The conditions Node resolves a target of `exports` or `imports` under when it imports a package.
 */
const NODE_CONDITIONS: readonly string[] = ['default', 'import', 'module-sync', 'node', 'node-addons'];

/**
 * A manifest's `exports` and every value nested in it; a value of `imports` nests alike.
 */
type TargetTree = Exclude<PackageManifest['exports'], undefined>;

/**
 * The part of a `package.json` that maps the package's own `#…` specifiers to its files.
 */
const ImportsManifestSchema = Schema.fromJsonString(
  Schema.Struct({
    imports: Schema.Record(Schema.String, Schema.String.pipe(Schema.NullOr, Schema.Tree)).pipe(Schema.optionalKey),
  }),
);

/**
 * Reads the `imports` of a manifest's text.
 */
const decodeImportsManifest = Schema.decodeUnknownEffect(ImportsManifestSchema);

/**
 * A failure to follow something a module loads.
 */
const notFollowed = (module: string, reason: string) => {
  return ImportNotFollowed.make({
    message: `${module}: ${reason}, so this cannot tell what it loads.`,
  });
};

/**
 * The target Node loads from one value of `exports` or `imports`: the text itself, the first fallback that resolves,
 * or the value of the first condition Node imports under; none for `null`.
 */
const nodeTarget = (tree: TargetTree): Option.Option<string> => {
  if (Predicate.isString(tree)) {
    return Option.some(tree);
  }

  if (Predicate.isNull(tree)) {
    return Option.none();
  }

  if (Array.isArray<TargetTree>(tree)) {
    return Array.findFirst(tree, nodeTarget);
  }

  return pipe(
    Record.toEntries(tree),
    Array.findFirst(([condition]) => {
      return Array.contains(NODE_CONDITIONS, condition);
    }),
    Option.flatMap(([, held]) => {
      return nodeTarget(held);
    }),
  );
};

/**
 * The value of `exports` for an entry: the subpath's where `exports` maps subpaths, the whole of it for `.` otherwise.
 */
const exportsOf = (exports: TargetTree, subpath: string): Option.Option<TargetTree> => {
  if (Predicate.isReadonlyObject(exports) && !Array.isArray<TargetTree>(exports) && Array.some(Record.keys(exports), String.startsWith('.'))) {
    return Record.get(exports, subpath);
  }

  return Option.liftPredicate(exports, () => {
    return subpath === '.';
  });
};

/**
 * A file below a workspace's folder, relative to the repository, from a target as a manifest writes it (`./src/a.ts`).
 */
const inWorkspace = (workspace: Workspace, target: string) => {
  return `${workspace.folder}/${pipe(target, String.replace(/^\.\//u, ''))}`;
};

/**
 * The files an import of a workspace package's entry makes Node read: the package's manifest, whose `exports` name the
 * entry, and the entry module. It fails on an entry the package does not export to Node.
 */
const entryFiles = Effect.fnUntraced(function* (module: string, workspace: Workspace, subpath: string) {
  const target = pipe(
    Option.fromUndefinedOr(workspace.manifest.exports),
    Option.flatMap((exports) => {
      return exportsOf(exports, subpath);
    }),
    Option.flatMap(nodeTarget),
  );

  if (Option.isNone(target)) {
    return yield* notFollowed(module, `${workspace.name} exports no entry ${subpath} that Node imports`);
  }

  return [`${workspace.folder}/package.json`, inWorkspace(workspace, target.value)];
});

/**
 * The target of a `#…` specifier under one key of a manifest's `imports`: the key itself, or a key with one `*`, whose
 * match fills the `*` of the target.
 */
const patternTarget = (specifier: string, key: string, tree: TargetTree): Option.Option<string> => {
  const [before, after] = pipe(key, String.split('*'));

  if (Predicate.isUndefined(after)) {
    return Option.flatMap(Option.liftPredicate(tree, Function.constant(key === specifier)), nodeTarget);
  }

  if (!pipe(specifier, String.startsWith(before)) || !pipe(specifier, String.endsWith(after))) {
    return Option.none();
  }

  const matched = pipe(specifier, String.slice(String.length(before), String.length(specifier) - String.length(after)));

  return Option.map(nodeTarget(tree), String.replaceAll('*', matched));
};

/**
 * The workspace a file of the repository belongs to: the one with the longest folder that holds it.
 */
const workspaceOf = Effect.fnUntraced(function* (workspaces: readonly Workspace[], file: string) {
  const holding = pipe(
    workspaces,
    Array.filter(({ folder }) => {
      return pipe(file, String.startsWith(`${folder}/`));
    }),
    Array.sortWith(({ folder }) => {
      return String.length(folder);
    }, Order.flip(Order.Number)),
    Array.head,
  );

  if (Option.isNone(holding)) {
    return yield* notFollowed(file, 'it is in no workspace of the repository');
  }

  return holding.value;
});

/**
 * The files a `#…` specifier makes Node read: the manifest of the module's own package, whose `imports` map it, and
 * the file under the longest key that matches. It fails on a specifier the manifest does not map.
 */
const ownFiles = Effect.fnUntraced(function* ({ root, workspaces }: Repository, module: string, specifier: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const workspace = yield* workspaceOf(workspaces, module);
  const manifest = `${workspace.folder}/package.json`;
  const text = yield* fileSystem.readFileString(`${root}/${manifest}`);

  const { imports = {} } = yield* decodeImportsManifest(text).pipe(
    Effect.mapError(() => {
      return notFollowed(module, `the \`imports\` of ${manifest} could not be read`);
    }),
  );

  const target = pipe(
    Record.toEntries(imports),
    Array.sortWith(([key]) => {
      return String.length(key);
    }, Order.flip(Order.Number)),
    Array.findFirst(([key, tree]) => {
      return patternTarget(specifier, key, tree);
    }),
  );

  if (Option.isNone(target)) {
    return yield* notFollowed(module, `the \`imports\` of ${manifest} map no ${specifier}`);
  }

  return [manifest, inWorkspace(workspace, target.value)];
});

/**
 * The name of the package a bare specifier names (`@scope/name`, `name`) and the subpath of its entry, `.` for none.
 */
const packageEntry = (specifier: string) => {
  const segments = pipe(specifier, String.split('/'));
  const [name, rest] = Array.splitAt(segments, pipe(specifier, String.startsWith('@')) ? 2 : 1);

  return {
    name: Array.join(name, '/'),
    subpath: Array.join(['.', ...rest], '/'),
  };
};

/**
 * Whether a specifier names a file by where it is and not a package: an absolute path, or a URL of any scheme but
 * `node:`, which names a built-in module.
 */
const isLocated = (specifier: string) => {
  if (pipe(specifier, String.startsWith('/'))) {
    return true;
  }

  return pipe(specifier, String.includes(':')) && !pipe(specifier, String.startsWith('node:'));
};

/**
 * The files a bare specifier makes Node read: the manifest and entry of the workspace package it names, none for a
 * package that is no workspace. It fails on a file named by an absolute path or a URL, which it does not resolve.
 */
const packageFiles = Effect.fnUntraced(function* (workspaces: readonly Workspace[], module: string, specifier: string) {
  if (isLocated(specifier)) {
    return yield* notFollowed(module, `it imports ${specifier}, a file by its absolute path or a URL`);
  }

  const { name, subpath } = packageEntry(specifier);

  const imported = Array.findFirst(workspaces, (candidate) => {
    return candidate.name === name;
  });

  if (Option.isNone(imported)) {
    return [];
  }

  return yield* entryFiles(module, imported.value, subpath);
});

/**
 * The files of the repository a specifier in a module makes Node read: a relative file, a file of the module's own
 * package (`#…`, through the `imports` of its manifest) with that manifest, or the manifest and entry of a workspace
 * package, whatever its scope. A package that is no workspace of the repository (`effect`, `node:…`) gives none: the
 * lockfile pins those. It fails on a file named by an absolute path or a URL, which it does not resolve.
 */
const filesOf = Effect.fnUntraced(function* (repository: Repository, module: string, specifier: string) {
  const path = yield* Path.Path;

  if (pipe(specifier, String.startsWith('.'))) {
    return [path.join(path.dirname(module), specifier)];
  }

  if (pipe(specifier, String.startsWith('#'))) {
    return yield* ownFiles(repository, module, specifier);
  }

  return yield* packageFiles(repository.workspaces, module, specifier);
});

/**
 * The files a TypeScript module makes Node read through its imports and re-exports. It fails on a module that loads
 * something the reader does not follow, so no form is passed over.
 */
const importedFiles = Effect.fnUntraced(function* (repository: Repository, module: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString(`${repository.root}/${module}`);
  const unread = unreadImports(text);

  if (Array.isReadonlyArrayNonEmpty(unread)) {
    return yield* notFollowed(module, `it holds ${Array.join(unread, ' | ')}`);
  }

  const files = yield* Effect.forEach(
    loadedSpecifiers(text),
    (specifier) => {
      return filesOf(repository, module, specifier);
    },
    {
      concurrency: 1,
    },
  );

  return Array.flatten(files);
});

/**
 * What one loaded file loads in turn: a TypeScript module's imports, and nothing for a JSON file that is there. It
 * fails on a file of any other kind (a `.js`, a `.node`), which this does not read, and on a JSON file that is missing.
 */
const loadedBy = Effect.fnUntraced(function* (repository: Repository, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  if (pipe(file, String.endsWith('.ts'))) {
    return yield* importedFiles(repository, file);
  }

  if (!pipe(file, String.endsWith('.json'))) {
    return yield* notFollowed(file, 'it is neither a TypeScript module nor a JSON file');
  }

  if (!(yield* fileSystem.exists(`${repository.root}/${file}`))) {
    return yield* notFollowed(file, 'it is not there');
  }

  return [];
});

/**
 * The failures of following a module's imports.
 */
type FollowError = ImportNotFollowed | PlatformError.PlatformError;

/**
 * Every file Node reads from the pending ones on, those seen already included.
 */
const followed = Effect.fnUntraced(function* (repository: Repository, seen: readonly string[], pending: readonly string[]): Effect.fn.Return<readonly string[], FollowError, FileSystem.FileSystem | Path.Path> {
  const [next, ...rest] = pending;

  if (Predicate.isUndefined(next)) {
    return seen;
  }

  if (Array.contains(seen, next)) {
    return yield* followed(repository, seen, rest);
  }

  const imported = yield* loadedBy(repository, next);

  return yield* followed(repository, [...seen, next], [...rest, ...imported]);
});

/**
 * Every file of the repository Node reads when it runs an entry module, relative to the repository: the module and,
 * transitively, each module it imports or re-exports, with the manifests that resolve them and the JSON files they
 * import. It fails with {@link ImportNotFollowed} wherever it cannot tell what a module loads.
 */
export const loadedFiles = (repository: Repository, entry: string) => {
  return followed(repository, [], [entry]);
};
