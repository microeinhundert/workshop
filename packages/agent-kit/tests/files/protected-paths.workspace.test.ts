import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { matchesAnyGlob } from '@microeinhundert/effect-kit';
import { type PackageManifest, type Repository, repositoryAt, type Workspace, workspaceRoot } from '@microeinhundert/workspaces';
import { Array, Effect, FileSystem, Option, Path, pipe, type PlatformError, Predicate, Record, String } from 'effect';

import protectedPathsFile from '#data/protected-paths.json' with { type: 'json' };
import { decodeProtectedPaths } from '#src/features/owner-approval/model/protected-paths.ts';

/**
 * The module of the owner-approval command, relative to the repository: it and what it imports, transitively, decide
 * the approval.
 */
const ROOTS = ['packages/agent-kit/src/app/cli/owner-approval-command.ts'];

/**
 * The modules that wire the command into the command line, where dropping it would disable the check: they are
 * protected too, and so is what they import from another workspace package, but the modules of this package they import
 * besides the command are not followed.
 */
const WIRING = ['packages/agent-kit/src/app/cli.ts', 'packages/agent-kit/src/app/cli/agent-kit-command.ts'];

/**
 * An import or a re-export of names that exist at run time (`import type { … }` does not match): the names and the
 * specifier.
 */
const NAMED_IMPORT = /(?:import|export) \{(?<names>[^}]*)\} from '(?<specifier>[^']+)'/gu;

/**
 * An import of a module's default export, as a data file is imported.
 */
const DEFAULT_IMPORT = /import \w+ from '(?<specifier>[^']+)'/gu;

/**
 * A specifier of the `imports` map every workspace package declares (`#src/*` is `./src/*`, `#data/*` is `./data/*`).
 */
const OWN_SPECIFIER = /^#(?<file>.+)$/u;

/**
 * A specifier of a workspace package's entry.
 */
const WORKSPACE_SPECIFIER = /^@microeinhundert\/[\w-]+$/u;

/**
 * The scope of the repository's packages, whose every import must resolve to a workspace entry.
 */
const WORKSPACE_SCOPE = '@microeinhundert/';

/**
 * What a module imports: the names it takes at run time (none for a default import) and where from.
 */
interface ModuleImport {
  readonly names: readonly string[];
  readonly specifier: string;
}

/**
 * A file the command's decision reaches, relative to the repository, and whether its own imports are followed: a module
 * is, while a data file, a manifest and a package's entry (whose re-exports are followed by name) are not.
 */
interface Reached {
  readonly file: string;
  readonly isFollowed: boolean;
}

/**
 * The names of an import clause that exist at run time, each as its module exports it: `type Name` is erased and `name
 * as alias` is read as `name`.
 */
const runtimeNames = (clause: string): readonly string[] => {
  return Array.flatMap(String.split(clause, ','), (written) => {
    const name = String.trim(written);

    if (String.isEmpty(name) || String.startsWith(name, 'type ')) {
      return [];
    }

    return [pipe(name, String.split(' as '), Array.headNonEmpty)];
  });
};

/**
 * The imports and re-exports of a module's text that exist at run time.
 */
const importsIn = (text: string): readonly ModuleImport[] => {
  const named = pipe(
    String.matchAll(text, NAMED_IMPORT),
    Array.fromIterable,
    Array.flatMap(({ groups }) => {
      return Option.all({
        names: Option.map(Option.fromUndefinedOr(groups?.names), runtimeNames),
        specifier: Option.fromUndefinedOr(groups?.specifier),
      }).pipe(Option.toArray);
    }),
  );

  const defaults = pipe(
    String.matchAll(text, DEFAULT_IMPORT),
    Array.fromIterable,
    Array.flatMap(({ groups }) => {
      return Option.fromUndefinedOr(groups?.specifier).pipe(
        Option.map((specifier) => {
          return {
            names: [],
            specifier,
          };
        }),
        Option.toArray,
      );
    }),
  );

  return [...named, ...defaults];
};

/**
 * A manifest's `exports` and every value nested in it.
 */
type ExportsTree = Exclude<PackageManifest['exports'], undefined>;

/**
 * Every target a package's `exports` names, whatever the subpath or the condition.
 */
const entryTargets = (exports: ExportsTree): readonly string[] => {
  if (Predicate.isString(exports)) {
    return [exports];
  }

  if (Predicate.isNull(exports)) {
    return [];
  }

  if (Array.isArray<ExportsTree>(exports)) {
    return Array.flatMap(exports, entryTargets);
  }

  return Array.flatMap(Record.values(exports), entryTargets);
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
 * The file of a workspace an own specifier (`#src/…`, `#data/…`) names, none for any other specifier.
 */
const ownFile = (workspace: Workspace, specifier: string): Option.Option<Reached> => {
  return pipe(
    String.match(specifier, OWN_SPECIFIER),
    Option.flatMapNullishOr((match) => {
      return match.groups?.file;
    }),
    Option.map((file) => {
      return {
        file: `${workspace.folder}/${file}`,
        isFollowed: String.startsWith(file, 'src/'),
      };
    }),
  );
};

/**
 * What an import of a workspace package's entry reaches: the package's manifest, whose `exports` name the entry, each
 * entry, which names the module of every export, and the modules the imported names are exported from, which are
 * followed. A module the entry loads for another name is not reached.
 */
const entryReach = Effect.fnUntraced(function* ({ root, workspaces }: Repository, { names, specifier }: ModuleImport) {
  const fileSystem = yield* FileSystem.FileSystem;

  const workspace = pipe(
    Array.findFirst(workspaces, ({ name }) => {
      return name === specifier;
    }),
    Option.getOrElse(() => {
      return assert.fail(`${specifier} is the entry of no workspace: a subpath entry is not followed yet, extend this test before importing one`);
    }),
  );

  const entries = Array.map(entryTargets(workspace.manifest.exports ?? null), (target) => {
    return `${workspace.folder}/${String.replace(target, /^\.\//u, '')}`;
  });

  const modules = yield* Effect.forEach(
    entries,
    (entry) => {
      return Effect.map(fileSystem.readFileString(`${root}/${entry}`), (text) => {
        return Array.flatMap(importsIn(text), (exported) => {
          if (Array.isReadonlyArrayEmpty(Array.intersection(exported.names, names))) {
            return [];
          }

          return Option.toArray(ownFile(workspace, exported.specifier));
        });
      });
    },
    {
      concurrency: 'unbounded',
    },
  );

  const fixed = Array.map([`${workspace.folder}/package.json`, ...entries], (file) => {
    return {
      file,
      isFollowed: false,
    };
  });

  return [...fixed, ...Array.flatten(modules)];
});

/**
 * What a module reaches through its imports: the files of its own package and, through the entries of other workspace
 * packages, the modules its imported names come from. A package outside the workspace reaches nothing.
 */
const reachOf = Effect.fnUntraced(function* (repository: Repository, module: string) {
  const { root, workspaces } = repository;
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString(`${root}/${module}`);
  const workspace = workspaceOf(workspaces, module);

  const reached = yield* Effect.forEach(
    importsIn(text),
    (imported) => {
      if (WORKSPACE_SPECIFIER.test(imported.specifier)) {
        return entryReach(repository, imported);
      }

      if (String.startsWith(imported.specifier, WORKSPACE_SCOPE)) {
        return assert.fail(`${module} imports ${imported.specifier}, a subpath entry, which this test does not follow yet: extend it first`);
      }

      return Effect.succeed(Option.toArray(ownFile(workspace, imported.specifier)));
    },
    {
      concurrency: 'unbounded',
    },
  );

  return Array.flatten(reached);
});

/**
 * Every file reachable from the pending ones, those seen already included.
 */
const reachable = Effect.fnUntraced(function* (repository: Repository, seen: readonly string[], pending: readonly Reached[]): Effect.fn.Return<readonly string[], PlatformError.PlatformError, FileSystem.FileSystem> {
  const [next, ...rest] = pending;

  if (Predicate.isUndefined(next)) {
    return seen;
  }

  if (Array.contains(seen, next.file)) {
    return yield* reachable(repository, seen, rest);
  }

  if (!next.isFollowed) {
    return yield* reachable(repository, [...seen, next.file], rest);
  }

  const reached = yield* reachOf(repository, next.file);

  return yield* reachable(repository, [...seen, next.file], [...rest, ...reached]);
});

/**
 * What a wiring module reaches outside its own package, which is followed; its own package's modules are not.
 */
const wiringReach = Effect.fnUntraced(function* (repository: Repository, module: string) {
  const reached = yield* reachOf(repository, module);
  const { folder } = workspaceOf(repository.workspaces, module);

  return Array.filter(reached, ({ file }) => {
    return !String.startsWith(file, `${folder}/`);
  });
});

layer(NodeServices.layer)('The protected paths', (it) => {
  it.effect('cover the modules the owner-approval command imports, transitively and across workspace packages, so weakening the check needs the owner', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* workspaceRoot(import.meta.dirname);
      const repository = yield* repositoryAt(root);
      const protectedPaths = yield* decodeProtectedPaths(protectedPathsFile);

      const wired = yield* Effect.forEach(
        WIRING,
        (module) => {
          return wiringReach(repository, module);
        },
        {
          concurrency: 'unbounded',
        },
      );

      const roots = Array.map(ROOTS, (file) => {
        return {
          file,
          isFollowed: true,
        };
      });

      const decisive = yield* reachable(repository, [], [...roots, ...Array.flatten(wired)]);
      const isProtected = matchesAnyGlob(protectedPaths.paths);

      const unprotected = Array.filter([...WIRING, ...decisive], (module) => {
        return !isProtected(path.normalize(module));
      });

      assert.isAbove(decisive.length, ROOTS.length);
      assert.include(decisive, 'packages/effect-kit/src/shared/lib/glob-match.ts');
      assert.deepStrictEqual(unprotected, []);
    });
  });
});
