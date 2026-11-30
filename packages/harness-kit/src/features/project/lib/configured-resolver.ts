import { Cache, Context, Effect, FileSystem, Option, Path, type Schema } from 'effect';

import { projectName } from '#src/features/project/api/project-identity.ts';
import { catalogFileJson, checkedCatalog, commandProject } from '#src/features/project/api/project-source.ts';
import { repositoryRoot, sessionFolder } from '#src/features/project/api/repository-root.ts';
import { detectStack, liesWithin, scopeRoot } from '#src/features/project/api/stack-detection.ts';
import { NotListed } from '#src/features/project/model/project-failures.ts';
import { projectOf } from '#src/features/project/model/project-resolution.ts';
import { ProjectResolver } from '#src/features/project/model/project-resolver.ts';
import { type ProjectSettings, ProjectSource } from '#src/features/project/model/project-settings.ts';
import type { PolicyScope, Stacks } from '#src/features/project/model/stacks.ts';

/**
 * What a scope's root is looked up by: the session's folder, the repository root and the scope; equal keys share one
 * lookup, since Effect compares plain objects by their fields.
 */
interface ScopeRootKey {
  readonly folder: string;
  readonly root: string;
  readonly scope: PolicyScope;
}

/**
 * How many scope roots, and how many resolved projects, one resolver keeps: far more than one hook call looks up.
 */
const CACHE_CAPACITY = 256;

/**
 * The project a catalog, read from the source with the given label, lists under the given name once it is checked
 * against the given stacks; none when it does not list it.
 */
const listedIn = (stacks: Stacks, label: string, name: string) => {
  return (json: Schema.Json) => {
    return Effect.map(checkedCatalog(label, json, stacks), (catalog) => {
      return projectOf(catalog, name);
    });
  };
};

/**
 * The project a source lists under the given name; none when it does not list it.
 */
const sourceProject = (settings: ProjectSettings, source: ProjectSource, name: string) => {
  return ProjectSource.$match(source, {
    Catalog: (catalog) => {
      return listedIn(settings.stacks, catalog.label, name)(catalog.catalog);
    },
    Command: (command) => {
      return commandProject(command.external, name);
    },
    File: (file) => {
      return Effect.flatMap(catalogFileJson(file.path), listedIn(settings.stacks, file.path, name));
    },
  });
};

/**
 * The project of the repository at a root, or `NotListed` with the stack detected there.
 */
const resolveProject = Effect.fn('resolveProject')(function* (settings: ProjectSettings, root: string) {
  const name = yield* projectName(root, settings.identity);

  const listed = yield* Option.match(settings.source, {
    onNone: () => {
      return Effect.succeedNone;
    },
    onSome: (source) => {
      return sourceProject(settings, source, name);
    },
  });

  if (Option.isSome(listed)) {
    return listed.value;
  }

  const detectedStack = yield* detectStack(root, settings.stacks);

  return yield* NotListed.make({
    detectedStack,
    message: `The repository ${name} (${root}) is not a listed project.`,
    repository: name,
  });
});

/**
 * The file system and paths of the context, alone: the call's own configuration (its `CLAUDE_PROJECT_DIR`) must stay in
 * place where they are provided again.
 */
const fileServices = Effect.map(Effect.context<FileSystem.FileSystem | Path.Path>(), Context.pick(FileSystem.FileSystem, Path.Path));

/**
 * The repository root of a call, on the given file system and paths.
 */
const rootWith = (services: Context.Context<FileSystem.FileSystem | Path.Path>) => {
  return (cwd: Option.Option<string>) => {
    return repositoryRoot(cwd).pipe(Effect.provideContext(services));
  };
};

/**
 * A cache of scope roots, each looked up once.
 */
const scopeRootCache = Cache.make({
  capacity: CACHE_CAPACITY,
  lookup: (key: ScopeRootKey) => {
    return scopeRoot(key.folder, key.root, key.scope);
  },
});

/**
 * The root of a scope for a file a call touches, looked up once per file folder in the given cache, on the given file
 * system and paths; none for a file outside the repository.
 */
const fileScopeRootWith = (services: Context.Context<FileSystem.FileSystem | Path.Path>, scopeRoots: Effect.Success<typeof scopeRootCache>) => {
  const path = Context.get(services, Path.Path);
  const rootOf = rootWith(services);

  return Effect.fn('fileScopeRoot')(function* (cwd: Option.Option<string>, file: string, scope: PolicyScope) {
    const folder = path.dirname(file);
    const root = yield* rootOf(cwd);

    if (!liesWithin(path, folder, root)) {
      return Option.none<string>();
    }

    return yield* Cache.get(scopeRoots, {
      folder,
      root,
      scope,
    });
  });
};

/**
 * The resolver of a configuration's project settings, on the file system, paths and process spawner of its context. A
 * hook builds it once it has loaded its configuration, whose settings it depends on, so it is a function of them rather
 * than a layer of the composition root. Its caches' lookups run on the services of the context they are made in; the roots run on its file system and paths alone, so the call's own configuration (its `CLAUDE_PROJECT_DIR`) stays in place.
 */
export const projectResolverFor = Effect.fn('projectResolverFor')(function* (settings: ProjectSettings) {
  const scopeRoots = yield* scopeRootCache;

  const projects = yield* Cache.make({
    capacity: CACHE_CAPACITY,
    lookup: (root: string) => {
      return resolveProject(settings, root);
    },
  });

  const services = yield* fileServices;

  const rootOf = rootWith(services);

  return ProjectResolver.of({
    fileScopeRoot: fileScopeRootWith(services, scopeRoots),
    repositoryRoot: rootOf,
    resolve: (root) => {
      return Cache.get(projects, root);
    },
    scopeRoot: Effect.fn('scopeRoot')(function* (cwd: Option.Option<string>, scope: PolicyScope) {
      const folder = yield* sessionFolder(cwd).pipe(Effect.provideContext(services));
      const root = yield* rootOf(cwd);

      return yield* Cache.get(scopeRoots, {
        folder,
        root,
        scope,
      });
    }),
  });
});
