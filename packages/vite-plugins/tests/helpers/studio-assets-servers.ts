import { Effect, FileSystem, Option, Path } from 'effect';
import { createServer, type Plugin, type ViteDevServer } from 'vite-plus';

import { studioAssets } from '#src/app/vite/studio-assets.ts';
import type { ScriptSize } from '#src/app/vite/widget-budget.ts';
import { BROWSER_ENTRIES, projectOf, WIDGET_ENTRY } from '#tests/helpers/browser-projects.ts';
import { StudioAssetsLoadError } from '#tests/helpers/studio-assets-failures.ts';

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
 * What a test sets of its server: the project's defines and the budget of the widget's script.
 */
interface ServerSettings {
  readonly define: {
    readonly [key: string]: string;
  };
  readonly widgetBudget: ScriptSize;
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
 * Starts a dev server over a project without a watcher of its own events (the test emits them), with the `studioAssets`
 * plugin, the given counter and the given project defines; closed when the test's scope closes.
 */
const startedServer = (root: string, counter: Plugin, { define, widgetBudget }: ServerSettings) => {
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
            widget: WIDGET_ENTRY.widget,
            widgetBudget,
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
export const studioAssetsServer = Effect.fn('studioAssetsServer')(function* (
  files: { readonly [key: string]: string },
  define: {
    readonly [key: string]: string;
  } = {},
  widgetBudget: ScriptSize = ROOMY_WIDGET_BUDGET,
) {
  const root = yield* projectOf(files);
  const counter = loadCounter();

  const server = yield* startedServer(root, counter.plugin, {
    define,
    widgetBudget,
  });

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
