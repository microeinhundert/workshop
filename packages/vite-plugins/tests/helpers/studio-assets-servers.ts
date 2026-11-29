import { Effect, FileSystem, Option, Path, type Record, Schema } from 'effect';
import { createServer, type Plugin, type ViteDevServer } from 'vite-plus';

import { studioAssets } from '#src/app/vite/studio-assets.ts';
import { BROWSER_ENTRIES, projectOf } from '#tests/helpers/browser-projects.ts';

/**
 * A Vite dev server over a project with the `studioAssets` plugin, and the number of times its virtual module was
 * loaded; closed when the test's scope closes.
 */
export interface StudioAssetsServer {
  readonly loads: () => number;
  readonly root: string;
  readonly server: ViteDevServer;
}

/**
 * A plugin that counts every load of the virtual module, which a reload of the module makes happen again.
 */
const loadCounter = () => {
  let count = 0;

  const plugin: Plugin = {
    enforce: 'pre',
    load: (id) => {
      if (id === '\0studio:assets') {
        count += 1;
      }

      return null;
    },
    name: 'count-studio-assets-loads',
  };

  return {
    loads: () => {
      return count;
    },
    plugin,
  };
};

/**
 * Starts a dev server over a project without a watcher of its own events (the test emits them), with the `studioAssets`
 * plugin, the given counter and the given project defines; closed when the test's scope closes.
 */
const startedServer = (root: string, counter: Plugin, define: Record.ReadonlyRecord<string, string>) => {
  return Effect.acquireRelease(
    Effect.promise(() => {
      return createServer({
        configFile: false,
        define,
        logLevel: 'silent',
        plugins: [
          counter,
          studioAssets({
            entries: BROWSER_ENTRIES,
          }),
        ],
        root,
        server: {
          middlewareMode: true,
          ws: false,
        },
      });
    }),
    (started) => {
      return Effect.promise(() => {
        return started.close();
      });
    },
  );
};

/**
 * Starts a dev server over a project of the given files, with the `studioAssets` plugin and a count of the loads of its
 * virtual module; the project config carries the given defines, none by default.
 */
export const studioAssetsServer = Effect.fn('studioAssetsServer')(function* (files: Record.ReadonlyRecord<string, string>, define: Record.ReadonlyRecord<string, string> = {}) {
  const root = yield* projectOf(files);
  const counter = loadCounter();
  const server = yield* startedServer(root, counter.plugin, define);

  const served: StudioAssetsServer = {
    loads: counter.loads,
    root,
    server,
  };

  return served;
});

/**
 * Writes a file below the project's root and reports the edit to the dev server's watcher.
 */
export const editFile = Effect.fn('editFile')(function* (served: StudioAssetsServer, file: string, text: string) {
  const path = yield* Path.Path;
  const fileSystem = yield* FileSystem.FileSystem;
  const target = path.join(served.root, file);

  yield* fileSystem.writeFileString(target, text);

  served.server.watcher.emit('change', target);
});

/**
 * The dev server could not compile the virtual module.
 */
class StudioAssetsLoadError extends Schema.TaggedError<
  StudioAssetsLoadError,
  {
    readonly brand: unique symbol;
  }
>()('StudioAssetsLoadError', {}) {}

/**
 * Imports the virtual module as the Worker's build does; succeeds with its exports, and fails with
 * `StudioAssetsLoadError` when the compile fails.
 */
export const importStudioAssets = (served: StudioAssetsServer) => {
  return Effect.tryPromise({
    catch: () => {
      return StudioAssetsLoadError.make({});
    },
    try: () => {
      return served.server.ssrLoadModule('studio:assets');
    },
  });
};

/**
 * The id the dev server's plugins resolve an import to, if any resolves it.
 */
export const resolvedId = (served: StudioAssetsServer, id: string) => {
  return Effect.promise(() => {
    return served.server.pluginContainer.resolveId(id);
  }).pipe(
    Effect.map((resolved) => {
      return Option.map(Option.fromNullishOr(resolved), ({ id: resolvedTo }) => {
        return resolvedTo;
      });
    }),
  );
};
