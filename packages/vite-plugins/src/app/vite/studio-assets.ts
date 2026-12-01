import { GzipCompressor, unindent } from '@studio/effect-kit';
import { Array, Effect, Function, HashSet, MutableRef, Option, Path, Record, Schema } from 'effect';
import { Digest } from 'effect/crypto';
import type { Plugin, ViteDevServer } from 'vite-plus';

import { type BrowserEntries, bundleBrowserEntries, type BundleFile, bundleWidgetEntry, type KeptOutModule } from '#src/app/vite/browser-bundle.ts';
import { BUNDLE_MODULES_PATH, type ModuleSizes, ModuleSizesSchema } from '#src/app/vite/bundle-modules.ts';
import { bundledModules, entryCode, hashFiles, servedFiles, stylesheetName, stylesheetText } from '#src/app/vite/bundle-output.ts';
import { devToolsDefinesOf } from '#src/app/vite/studio-devtools.ts';
import { checkWidgetBudget, type ScriptSize } from '#src/app/vite/widget-budget.ts';

/**
 * Virtual module id through which the Worker imports its compiled browser assets.
 */
const STUDIO_ASSETS_MODULE = 'studio:assets';

/**
 * Vite-internal id of the virtual module; the `\0` prefix keeps other plugins from treating it as a file.
 */
const RESOLVED_STUDIO_ASSETS_MODULE = `\0${STUDIO_ASSETS_MODULE}`;

/**
 * Encodes one value as a JSON literal, which is also valid JavaScript source.
 */
const encodeText = Schema.encodeEffect(Schema.fromJsonString(Schema.String));

/**
 * Encodes named file contents as a JSON object literal.
 */
const encodeFiles = Schema.encodeEffect(Schema.fromJsonString(Schema.Record(Schema.String, Schema.String)));

/**
 * Encodes the size of every module of a bundle, by its name, as JSON.
 */
const encodeModuleSizes = Schema.encodeEffect(Schema.fromJsonString(ModuleSizesSchema));

/**
 * Options of {@link studioAssets}: the page entries the Worker serves, the modules the pages' bundle and the widget's
 * must not hold, each with its reason, and the source of the widget entry it inlines into the MCP Apps resource, with
 * the budget its script must stay within.
 */
interface StudioAssetsOptions {
  readonly entries: BrowserEntries;
  readonly keptOut: readonly KeptOutModule[];
  readonly widget: string;
  readonly widgetBudget: ScriptSize;
}

/**
 * The compiled `studio:assets` module: its JavaScript source, the ids of the modules it was bundled from and the size of
 * each module of the bundle, by its name, as JSON.
 */
interface CompiledStudioAssets {
  readonly modules: HashSet.HashSet<string>;
  readonly sizes: string;
  readonly source: string;
}

/**
 * The files of the two browser builds, the pages' bundle and the widget's, and the size of every module of the pages'
 * bundle.
 */
interface StudioBundles {
  readonly page: readonly BundleFile[];
  readonly pageSizes: ModuleSizes;
  readonly widget: readonly BundleFile[];
}

/**
 * Builds the page entries, then the widget entry, on the project's root and defines, each checked against the same
 * modules kept out of the browser. One after the other: Vite's `build` runs to its end even when its fiber is
 * interrupted, so a page bundle refused for a kept-out module would otherwise leave the widget build running. The
 * sequence costs no measurable time: a Site build took 7.3 to 7.9 s with it, 7.7 to 8.5 s with the two side by side.
 */
const bundleStudioAssets = Effect.fn('bundleStudioAssets')(function* (state: StudioAssetsState, { entries, keptOut, widget }: StudioAssetsOptions) {
  const build = {
    define: MutableRef.get(state.define),
    keptOut,
    root: MutableRef.get(state.root),
  };

  const page = yield* bundleBrowserEntries({
    ...build,
    entries,
  });

  const widgetFiles = yield* bundleWidgetEntry({
    ...build,
    entries: {
      widget,
    },
  });

  const bundles: StudioBundles = {
    page: page.files,
    pageSizes: page.sizes,
    widget: widgetFiles,
  };

  return bundles;
});

/**
 * Renders the builds as the JavaScript source of the `studio:assets` module: the page's version, served files, hydrate
 * script and stylesheet name, and the widget's script and stylesheet text. The version covers the page's files only,
 * since the widget is never served by URL.
 */
const renderStudioAssets = Effect.fn('renderStudioAssets')(function* ({ page, widget }: StudioBundles) {
  const version = yield* hashFiles(page);

  const [assetVersion, browserFiles, browserHydrate, stylesheet, widgetScript, widgetStylesheet] = yield* Effect.all(
    [encodeText(version), encodeFiles(servedFiles(page)), encodeText(entryCode(page, 'hydrate')), encodeText(stylesheetName(page)), encodeText(entryCode(widget, 'widget')), encodeText(stylesheetText(widget))],
    {
      concurrency: 'unbounded',
    },
  );

  return unindent`
    export const assetVersion = ${assetVersion};
    export const browserFiles = ${browserFiles};
    export const browserHydrate = ${browserHydrate};
    export const stylesheet = ${stylesheet};
    export const widgetScript = ${widgetScript};
    export const widgetStylesheet = ${widgetStylesheet};
  `;
});

/**
 * Compiles the page entries and the widget entry into the `studio:assets` module's source and the modules they were
 * bundled from.
 */
const compileStudioAssets = Effect.fn('compileStudioAssets')(function* (state: StudioAssetsState, options: StudioAssetsOptions) {
  const bundles = yield* bundleStudioAssets(state, options);

  yield* checkWidgetBudget(entryCode(bundles.widget, 'widget'), options.widgetBudget);

  const source = yield* renderStudioAssets(bundles);
  const sizes = yield* encodeModuleSizes(bundles.pageSizes);

  const compiled: CompiledStudioAssets = {
    modules: HashSet.union(bundledModules(bundles.page), bundledModules(bundles.widget)),
    sizes,
    source,
  };

  return compiled;
});

/**
 * Source files whose edit may change the browser bundle: scripts and stylesheets. Local runtime state, such as the R2
 * data under `.wrangler/`, never matches.
 */
const BUNDLE_SOURCE = /\.(?:css|[cm]?[jt]sx?)$/u;

/**
 * What the plugin learns while Vite runs: the project root and the defines the browser build takes over, once the
 * config is resolved, the modules the last compiled bundle was built from, none while no compile has succeeded since
 * the last attempt, and the size of each module of the last bundle compiled, as JSON, none before the first.
 */
interface StudioAssetsState {
  readonly bundled: MutableRef.MutableRef<Option.Option<HashSet.HashSet<string>>>;
  readonly define: MutableRef.MutableRef<{
    readonly [key: string]: string;
  }>;
  readonly root: MutableRef.MutableRef<string>;
  readonly sizes: MutableRef.MutableRef<Option.Option<string>>;
}

/**
 * Compiles the `studio:assets` module and remembers the modules it was bundled from and their sizes, or forgets both
 * when the compile fails, so that the next edit of any source recompiles and no stale sizes are served.
 */
const loadStudioAssets = (state: StudioAssetsState, options: StudioAssetsOptions) => {
  const compiled = compileStudioAssets(state, options).pipe(
    Effect.map(({ modules, sizes, source }) => {
      MutableRef.set(state.bundled, Option.some(modules));
      MutableRef.set(state.sizes, Option.some(sizes));

      return source;
    }),
    Effect.tapError(() => {
      return Effect.sync(() => {
        MutableRef.set(state.bundled, Option.none());
        MutableRef.set(state.sizes, Option.none());
      });
    }),
  );

  return Effect.runPromise(compiled.pipe(Effect.provide([Digest.layerWebCrypto, GzipCompressor.layer, Path.layer])));
};

/**
 * Whether an edited file can change the next bundle: a module the last bundle was built from, or any source while no
 * compile has succeeded, because the file that broke the compile is not among the last bundle's modules.
 */
const isBundleSource = (state: StudioAssetsState, file: string) => {
  return Option.match(MutableRef.get(state.bundled), {
    onNone: () => {
      return BUNDLE_SOURCE.test(file);
    },
    onSome: (modules) => {
      return HashSet.has(modules, file);
    },
  });
};

/**
 * Reloads the virtual module in every environment that loaded it, so its next import recompiles the browser bundle.
 */
const reloadStudioAssets = (server: ViteDevServer) => {
  Array.forEach(Record.values(server.environments), (environment) => {
    Option.match(Option.fromUndefinedOr(environment.moduleGraph.getModuleById(RESOLVED_STUDIO_ASSETS_MODULE)), {
      onNone: Function.constVoid,
      onSome: (module) => {
        void environment.reloadModule(module);
      },
    });
  });
};

/**
 * Creates the dev server hook that watches the sources, where an edit that can change the next bundle reloads the
 * virtual module, and serves the size of every module of the last bundle on {@link BUNDLE_MODULES_PATH} (404 before
 * the first compile).
 */
const watchBundleSources = (state: StudioAssetsState) => {
  return (server: ViteDevServer) => {
    server.watcher.on('change', (file) => {
      if (isBundleSource(state, file)) {
        reloadStudioAssets(server);
      }
    });

    server.middlewares.use(BUNDLE_MODULES_PATH, (_request, response) => {
      Option.match(MutableRef.get(state.sizes), {
        onNone: () => {
          response.writeHead(404).end('No browser bundle is compiled yet.');
        },
        onSome: (sizes) => {
          response
            .writeHead(200, {
              'content-type': 'application/json',
            })
            .end(sizes);
        },
      });
    });
  };
};

/**
 * Serves the compiled browser bundle, its stylesheet and the widget's script and stylesheet text to the Worker as the
 * virtual `studio:assets` module. The Worker embeds them, so the deployment is the single `dist/server/index.js` module. In development, an edit
 * of any module the last bundle was built from, in the project or in a workspace package, reloads the module, which
 * recompiles the bundle on its next import; after a failed compile, an edit of any script or stylesheet does. The
 * browser build takes over the project config's Effect UI DevTools defines, and fails when the bundle holds a module
 * kept out of it. The dev server serves the size of every module of the last bundle on {@link BUNDLE_MODULES_PATH}.
 */
export const studioAssets = (options: StudioAssetsOptions): Plugin => {
  const state: StudioAssetsState = {
    bundled: MutableRef.make(Option.none()),
    define: MutableRef.make(Record.empty()),
    root: MutableRef.make(''),
    sizes: MutableRef.make(Option.none()),
  };

  return {
    configResolved: (config) => {
      MutableRef.set(state.define, devToolsDefinesOf(config));
      MutableRef.set(state.root, config.root);
    },
    configureServer: watchBundleSources(state),
    load: (id): null | Promise<string> => {
      if (id !== RESOLVED_STUDIO_ASSETS_MODULE) {
        return null;
      }

      return loadStudioAssets(state, options);
    },
    name: 'studio-assets',
    resolveId: (id) => {
      if (id !== STUDIO_ASSETS_MODULE) {
        return null;
      }

      return RESOLVED_STUDIO_ASSETS_MODULE;
    },
  };
};
