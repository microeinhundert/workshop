import { Effect, FileSystem, Inspectable, Option, Path } from 'effect';
import { HttpClient, HttpClientRequest } from 'effect/http';
import { createServer, type Plugin, type ViteDevServer } from 'vite-plus';

import type { KeptOutModule } from '#src/app/vite/browser-bundle.ts';
import { BUNDLE_MODULES_PATH } from '#src/app/vite/bundle-modules.ts';
import { studioAssets } from '#src/app/vite/studio-assets.ts';
import type { ScriptSize } from '#src/app/vite/widget-budget.ts';
import { BROWSER_ENTRIES, projectOf, WIDGET_ENTRY } from '#tests/helpers/browser-projects.ts';
import { DevServerNotListening, StudioAssetsLoadError } from '#tests/helpers/studio-assets-failures.ts';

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
 * What a test sets of its server's plugin beyond its defaults: the modules it keeps out of the bundle (none by default)
 * and the budget of the widget's script ({@link ROOMY_WIDGET_BUDGET} by default).
 */
interface PluginSettings {
  readonly keptOut?: readonly KeptOutModule[];
  readonly widgetBudget?: ScriptSize;
}

/**
 * A budget the test project's widget stays far below.
 */
export const ROOMY_WIDGET_BUDGET: ScriptSize = {
  gzipBytes: 100_000,
  rawBytes: 100_000,
};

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
 * Starts a created dev server listening; fails with {@link DevServerNotListening} when it cannot.
 */
const listening = (server: ViteDevServer) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return DevServerNotListening.make({
        message: Inspectable.toStringUnknown(cause),
      });
    },
    try: () => {
      return server.listen();
    },
  });
};

/**
 * Starts a dev server over a project on a free loopback port, without a watcher of its own events (the test emits
 * them), with the given plugins and project defines. The server is closed when the test's scope closes, also when it
 * fails to listen.
 */
const startedServer = Effect.fnUntraced(function* (root: string, plugins: readonly Plugin[], define: { readonly [key: string]: string }) {
  const created = yield* Effect.acquireRelease(
    Effect.promise(() => {
      return createServer({
        configFile: false,
        define,
        logLevel: 'silent',
        plugins: [...plugins],
        root,
        server: {
          host: '127.0.0.1',
          port: 0,
          ws: false,
        },
      });
    }),
    (server) => {
      return Effect.promise(() => {
        return server.close();
      });
    },
  );

  return yield* listening(created);
});

/**
 * Starts a dev server over a project of the given files, with the `studioAssets` plugin and a count of the loads of its
 * virtual module; the project config carries the given defines, none by default, and the plugin takes the given settings.
 */
export const studioAssetsServer = Effect.fn('studioAssetsServer')(function* (
  files: { readonly [key: string]: string },
  define: {
    readonly [key: string]: string;
  } = {},
  { keptOut = [], widgetBudget = ROOMY_WIDGET_BUDGET }: PluginSettings = {},
) {
  const root = yield* projectOf(files);
  const counter = loadCounter();

  const server = yield* startedServer(
    root,
    [
      counter.plugin,
      studioAssets({
        entries: BROWSER_ENTRIES,
        keptOut,
        widget: WIDGET_ENTRY.widget,
        widgetBudget,
      }),
    ],
    define,
  );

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
 * Imports the virtual module as the Worker's build does; succeeds with its exports, and fails with
 * `StudioAssetsLoadError` when the compile fails.
 */
export const importStudioAssets = (served: StudioAssetsServer) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return StudioAssetsLoadError.make({
        message: String(cause),
      });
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

/**
 * Requests the size of every module of the last bundle from the dev server; succeeds with the response, whatever its
 * status.
 */
export const requestBundleModules = Effect.fn('requestBundleModules')(function* (served: StudioAssetsServer) {
  const base = yield* Effect.fromNullishOr(served.server.resolvedUrls?.local[0]);

  const httpClient = yield* HttpClient.HttpClient;

  return yield* httpClient.pipe(HttpClient.mapRequest(HttpClientRequest.prependUrl(base))).get(BUNDLE_MODULES_PATH);
});
