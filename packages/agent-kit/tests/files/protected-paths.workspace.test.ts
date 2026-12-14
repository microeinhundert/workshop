import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { matchesAnyGlob } from '@microeinhundert/effect-kit';
import { type PackageManifest, type Repository, repositoryAt, type Workspace, workspaceRoot } from '@microeinhundert/workspaces';
import { Array, Effect, FileSystem, Option, Path, pipe, type PlatformError, Predicate, Record, String } from 'effect';

import protectedPathsFile from '#data/protected-paths.json' with { type: 'json' };
import { decodeProtectedPaths } from '#src/features/owner-approval/model/protected-paths.ts';
import { loadedSpecifiers, unreadImports } from '#tests/helpers/module-imports.ts';

/**
 * The module `node src/app/cli.ts owner-approval` starts, relative to the repository: Node evaluates it and every
 * module it imports, transitively, before the command decides, so each of them can change the decision.
 */
const ENTRY = 'packages/agent-kit/src/app/cli.ts';

/**
 * A specifier of a workspace package: its name and the subpath of its entry, none for the entry `.`.
 */
const WORKSPACE_SPECIFIER = /^(?<name>@microeinhundert\/[\w-]+)(?<subpath>\/.+)?$/u;

/**
 * The conditions Node resolves an `exports` target under when it imports a package.
 */
const NODE_CONDITIONS: readonly string[] = ['default', 'import', 'module-sync', 'node', 'node-addons'];

/**
 * A manifest's `exports` and every value nested in it.
 */
type ExportsTree = Exclude<PackageManifest['exports'], undefined>;

/**
 * The target Node loads from one value of `exports`: the text itself, the first fallback that resolves, or the value of
 * the first condition Node imports under; none for `null`.
 */
const nodeTarget = (exports: ExportsTree): Option.Option<string> => {
  if (Predicate.isString(exports)) {
    return Option.some(exports);
  }

  if (Predicate.isNull(exports)) {
    return Option.none();
  }

  if (Array.isArray<ExportsTree>(exports)) {
    return Array.findFirst(exports, nodeTarget);
  }

  return pipe(
    Record.toEntries(exports),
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
const exportsOf = (exports: ExportsTree, subpath: string): Option.Option<ExportsTree> => {
  if (Predicate.isReadonlyObject(exports) && !Array.isArray<ExportsTree>(exports) && Array.some(Record.keys(exports), String.startsWith('.'))) {
    return Record.get(exports, subpath);
  }

  return Option.liftPredicate(exports, () => {
    return subpath === '.';
  });
};

/**
 * The workspace a file of the repository belongs to.
 */
const workspaceOf = (workspaces: readonly Workspace[], file: string): Workspace => {
  return pipe(
    Array.findFirst(workspaces, ({ folder }) => {
      return String.startsWith(file, `${folder}/`);
    }),
    Option.getOrElse(() => {
      return assert.fail(`${file} is in no workspace of the repository`);
    }),
  );
};

/**
 * The files an import of a workspace package's entry makes Node read: the package's manifest, whose `exports` name the
 * entry, and the entry module, relative to the repository. It fails on a package or an entry the repository lacks.
 */
const entryFiles = (workspaces: readonly Workspace[], name: string, subpath: string): readonly string[] => {
  const workspace = pipe(
    Array.findFirst(workspaces, (candidate) => {
      return candidate.name === name;
    }),
    Option.getOrElse(() => {
      return assert.fail(`${name} is no workspace of the repository`);
    }),
  );

  const target = pipe(
    Option.fromUndefinedOr(workspace.manifest.exports),
    Option.flatMap((exports) => {
      return exportsOf(exports, subpath);
    }),
    Option.flatMap(nodeTarget),
    Option.getOrElse(() => {
      return assert.fail(`${name} exports no entry ${subpath} that Node imports`);
    }),
  );

  return [`${workspace.folder}/package.json`, `${workspace.folder}/${String.replace(target, /^\.\//u, '')}`];
};

/**
 * The files of the repository a specifier in a module makes Node read: a relative file, a file of the module's own
 * package (`#src/…`, `#data/…`, which every workspace package maps to its folders) with the manifest that maps it, or
 * the manifest and entry of another workspace package. A package outside the repository's workspaces (`effect`,
 * `node:…`) gives none: the lockfile pins those.
 */
const filesOf = Effect.fnUntraced(function* (workspaces: readonly Workspace[], module: string, specifier: string) {
  const path = yield* Path.Path;
  const workspace = workspaceOf(workspaces, module);

  if (String.startsWith(specifier, '.')) {
    return [path.join(path.dirname(module), specifier)];
  }

  if (String.startsWith(specifier, '#')) {
    return [`${workspace.folder}/package.json`, `${workspace.folder}/${String.slice(1)(specifier)}`];
  }

  return pipe(
    String.match(specifier, WORKSPACE_SPECIFIER),
    Option.flatMapNullishOr((match) => {
      return match.groups;
    }),
    Option.match({
      onNone: (): readonly string[] => {
        return [];
      },
      onSome: ({ name, subpath }) => {
        return entryFiles(workspaces, name ?? '', `.${subpath ?? ''}`);
      },
    }),
  );
});

/**
 * The files a module makes Node read through its imports and re-exports. It fails on a module with an import the reader
 * does not understand, so a form it cannot follow is never passed over.
 */
const importedFiles = Effect.fnUntraced(function* ({ root, workspaces }: Repository, module: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString(`${root}/${module}`);
  const unread = unreadImports(text);

  if (Array.isReadonlyArrayNonEmpty(unread)) {
    return assert.fail(`${module} holds imports this test cannot follow, so it cannot tell what the command loads: ${Array.join(unread, ' | ')}`);
  }

  const files = yield* Effect.forEach(
    loadedSpecifiers(text),
    (specifier) => {
      return filesOf(workspaces, module, specifier);
    },
    {
      concurrency: 'unbounded',
    },
  );

  return Array.flatten(files);
});

/**
 * Every file Node reads from the pending ones on, those seen already included: a TypeScript module's imports are
 * followed, a manifest and a data file are read and import nothing.
 */
const loaded = Effect.fnUntraced(function* (repository: Repository, seen: readonly string[], pending: readonly string[]): Effect.fn.Return<readonly string[], PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const [next, ...rest] = pending;

  if (Predicate.isUndefined(next)) {
    return seen;
  }

  if (Array.contains(seen, next)) {
    return yield* loaded(repository, seen, rest);
  }

  if (!String.endsWith(next, '.ts')) {
    return yield* loaded(repository, [...seen, next], rest);
  }

  const imported = yield* importedFiles(repository, next);

  return yield* loaded(repository, [...seen, next], [...rest, ...imported]);
});

layer(NodeServices.layer)('The protected paths', (it) => {
  it.effect('cover every file of the repository the owner-approval command loads before it decides, so weakening the check needs the owner', () => {
    return Effect.gen(function* () {
      const root = yield* workspaceRoot(import.meta.dirname);
      const repository = yield* repositoryAt(root);
      const protectedPaths = yield* decodeProtectedPaths(protectedPathsFile);
      const decisive = yield* loaded(repository, [], [ENTRY]);
      const isProtected = matchesAnyGlob(protectedPaths.paths);

      const unprotected = Array.filter(decisive, (file) => {
        return !isProtected(file);
      });

      assert.include(decisive, 'packages/agent-kit/src/features/owner-approval/lib/owner-approval-reasons.ts');
      assert.include(decisive, 'packages/effect-kit/src/shared/lib/glob-match.ts');
      assert.deepStrictEqual(unprotected, []);
    });
  });
});
