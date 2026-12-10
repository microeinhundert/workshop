import { NodeServices } from '@effect/platform-node';
import { Array, Context, Effect, FileSystem, HashMap, Layer, Option, Path, pipe, String, Tuple } from 'effect';
import { Url } from 'effect/http';
import type { Metafile } from 'esbuild';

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
 * Source folders of the workspace packages the Worker bundles, relative to the Site, with their package names. The
 * import graph names their modules by these paths; the architecture names them by package specifier.
 */
const PACKAGE_SOURCES: readonly (readonly [string, string])[] = [
  ['@microeinhundert/studio-icons', '../../packages/icons/src'],
  ['@microeinhundert/studio-ui', '../../packages/ui/src'],
];

/**
 * Folders below the Site's `src` and the packages' source folders that hold production modules.
 */
const SOURCE_FOLDERS: readonly string[] = [
  'src',
  ...Array.map(PACKAGE_SOURCES, ([, folder]) => {
    return folder;
  }),
];

/**
 * Test support a package publishes in its source folder, which no production module imports.
 */
const TEST_SUPPORT = /\/testing\//u;

/**
 * Whether a graph path names a production module: one in the Site's `src` or in a package's source folder.
 */
export const isProductionPath = (path: string) => {
  return Array.some(SOURCE_FOLDERS, (folder) => {
    return pipe(path, String.startsWith(`${folder}/`));
  });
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
const sourceModules = Effect.fn('sourceModules')(function* (root: string) {
  const modules = yield* Effect.forEach(
    SOURCE_FOLDERS,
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
  const modules = yield* sourceModules(root);
  const graph: Metafile['inputs'] = yield* buildGraph(root, modules);
  const sources = yield* readSources(root, modules);

  return {
    graph,
    modules,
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
 * Package specifier of a module in a workspace package's source folder
 * (`../../packages/ui/src/shared/ui/modal/modal.ts` → `@microeinhundert/studio-ui/shared/ui/modal/modal.ts`), or none
 * for any other path.
 */
export const workspaceSpecifierOf = (path: string) => {
  return Option.map(
    Array.findFirst(PACKAGE_SOURCES, ([, folder]) => {
      return pipe(path, String.startsWith(`${folder}/`));
    }),
    ([name, folder]) => {
      return `${name}/${pipe(path, String.slice(folder.length + 1))}`;
    },
  );
};
