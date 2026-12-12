import { NodeServices } from '@effect/platform-node';
import { workspaceRole } from '@microeinhundert/architecture-lint/dependency-violation';
import { Array, Cause, Context, Effect, FileSystem, HashMap, Layer, Option, Path, pipe, type PlatformError, Record, Schema, String, Tuple } from 'effect';
import { Url } from 'effect/http';
import type { Metafile } from 'esbuild';

import { SITE_ARCHITECTURE } from '#tooling/architecture.ts';
import { esbuild } from '#tooling/esbuild.ts';

/**
 * Runtime bundles whose graphs together reach every production module.
 */
const ENTRY_POINTS = ['src/app/worker.ts', 'src/app/ui/hydrate-entry.ts', 'src/app/ui/document-styles.ts'];

/**
 * Whether a project path names a TypeScript module rather than a declaration file.
 */
const isSourceModule = (path: string) => {
  return pipe(path, String.endsWith('.ts')) && !pipe(path, String.endsWith('.d.ts'));
};

/**
 * A workspace package the Worker bundles: its name, which the architecture classifies, and its source folder relative
 * to the Site, by which the import graph names its modules.
 */
interface PackageSource {
  readonly folder: string;
  readonly name: string;
}

/**
 * The part of the Site's manifest that names the packages it runs on.
 */
const SiteManifestSchema = Schema.Struct({
  dependencies: Schema.Record(Schema.String, Schema.String),
});

/**
 * Real folder of an installed package, found in the `node_modules` folder nearest above `from` that holds it, through
 * the link the workspace install puts there.
 */
const installedFolder = Effect.fnUntraced(function* (from: string, name: string): Effect.fn.Return<string, Cause.NoSuchElementError | PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const candidate = path.join(from, 'node_modules', name);

  if (yield* fileSystem.exists(candidate)) {
    return yield* fileSystem.realPath(candidate);
  }

  const parent = path.dirname(from);

  if (parent === from) {
    return yield* new Cause.NoSuchElementError(`${name} is not installed`);
  }

  return yield* installedFolder(parent, name);
});

/**
 * Source folders of the Site's runtime dependencies that the architecture gives a role, read from its manifest and
 * resolved through the install to the workspace folder each links to, so a package added to the Site is analysed
 * without a second list.
 */
const packageSources = Effect.fn('packageSources')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const manifestPath = path.resolve(root, 'package.json');
  const text = yield* fileSystem.readFileString(manifestPath);
  const manifest = yield* Schema.decodeEffect(Schema.fromJsonString(SiteManifestSchema))(text);

  const names = Array.filter(Record.keys(manifest.dependencies), (name) => {
    return Option.isSome(workspaceRole(SITE_ARCHITECTURE, name));
  });

  return yield* Effect.forEach(
    names,
    (name) => {
      return Effect.map(installedFolder(root, name), (folder) => {
        const source: PackageSource = {
          folder: path.join(path.relative(root, folder), 'src'),
          name,
        };

        return source;
      });
    },
    {
      concurrency: 'unbounded',
    },
  );
});

/**
 * Test support a package publishes in its source folder, which no production module imports.
 */
const TEST_SUPPORT = /\/testing\//u;

/**
 * Folders, relative to the Site, that hold production modules: its `src` and the packages' source folders.
 */
const sourceFoldersOf = (packages: readonly PackageSource[]) => {
  return Array.prepend(
    Array.map(packages, (source) => {
      return source.folder;
    }),
    'src',
  );
};

/**
 * Site-relative paths of every TypeScript module of one source folder, excluding declarations and test support.
 */
const modulesBelow = Effect.fn('modulesBelow')(function* (root: string, folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const entries = yield* fileSystem.readDirectory(path.resolve(root, folder), {
    recursive: true,
  });

  const paths = Array.map(entries, (entry) => {
    return `${folder}/${entry}`;
  });

  return Array.filter(paths, (file) => {
    return isSourceModule(file) && !TEST_SUPPORT.test(file);
  });
});

/**
 * Site-relative paths of every production TypeScript module, in the Site's `src` and in the packages the Worker
 * bundles, excluding declarations, in sorted order.
 */
const sourceModules = Effect.fn('sourceModules')(function* (root: string, packages: readonly PackageSource[]) {
  const modules = yield* Effect.forEach(
    sourceFoldersOf(packages),
    (folder) => {
      return modulesBelow(root, folder);
    },
    {
      concurrency: 'unbounded',
    },
  );

  return Array.sort(Array.flatten(modules), String.Order);
});

/**
 * Import graph of the runtime bundles plus the type-only contract modules they do not import. Every module is an entry
 * point, so the build splits the code they share into chunks: without splitting, each entry point's output repeats its
 * whole import graph and the build holds gigabytes of output in memory.
 */
const buildGraph = Effect.fn('buildGraph')(function* (root: string, modules: readonly string[]) {
  const { metafile } = yield* esbuild({
    absWorkingDir: root,
    bundle: true,
    entryPoints: Array.dedupe(Array.appendAll(ENTRY_POINTS, modules)),
    external: ['studio:assets'],
    format: 'esm',
    metafile: true,
    outdir: 'architecture-check',
    platform: 'neutral',
    splitting: true,
    tsconfig: 'tsconfig.app.json',
    write: false,
  });

  return metafile.inputs;
});

/**
 * Source text of every module, read once up front so tests inspect code synchronously.
 */
const readSources = Effect.fn('readSources')(function* (root: string, modules: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const sources = yield* Effect.forEach(
    modules,
    (file) => {
      return Effect.map(fileSystem.readFileString(path.resolve(root, file)), (source) => {
        return Tuple.make(file, source);
      });
    },
    {
      concurrency: 'unbounded',
    },
  );

  return HashMap.fromIterable(sources);
});

/**
 * Production modules, their resolved import graph and their source text.
 */
const loadProject = Effect.gen(function* () {
  const path = yield* Path.Path;
  const url = yield* Effect.fromResult(Url.fromString('../..', import.meta.url));
  const root = yield* path.fromFileUrl(url);
  const packages = yield* packageSources(root);
  const modules = yield* sourceModules(root, packages);
  const graph: Metafile['inputs'] = yield* buildGraph(root, modules);
  const sources = yield* readSources(root, modules);

  return {
    graph,
    modules,
    packages,
    sources,
  };
});

/**
 * The analyzed production code.
 */
export type AnalyzedProject = Effect.Success<typeof loadProject>;

/**
 * The analyzed production code, loaded once for every check of the suite.
 */
export class Project extends Context.Service<Project, AnalyzedProject>()('@microeinhundert/studio-site/tests/helpers/production-project/Project') {}

/**
 * Loads the project from disk with Node's file system.
 */
export const projectLayer = Layer.effect(Project, loadProject).pipe(Layer.provide(NodeServices.layer));

/**
 * Whether a graph path names a production module: one in the Site's `src` or in a package's source folder.
 */
export const isProductionPath = (project: AnalyzedProject) => {
  const folders = sourceFoldersOf(project.packages);

  return (path: string) => {
    return Array.some(folders, (folder) => {
      return pipe(path, String.startsWith(`${folder}/`));
    });
  };
};

/**
 * Package specifier of a module in a workspace package's source folder
 * (`../../packages/ui/src/app/studio-ui.ts` → `@microeinhundert/studio-ui/app/studio-ui.ts`), or none
 * for any other path.
 */
export const workspaceSpecifierOf = (project: AnalyzedProject, path: string) => {
  return Option.map(
    Array.findFirst(project.packages, (source) => {
      return pipe(path, String.startsWith(`${source.folder}/`));
    }),
    (source) => {
      return `${source.name}/${pipe(path, String.slice(source.folder.length + 1))}`;
    },
  );
};
