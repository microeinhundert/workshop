import { Array, Effect, Predicate } from 'effect';
import { build, type InlineConfig, type Rolldown } from 'vite-plus';

import { BrowserBundleError } from '#src/app/vite/browser-bundle-failures.ts';
import { STUDIO_CSS, studioCssModules } from '#src/app/vite/css-modules.ts';

/**
 * Sources of the browser build's entries, relative to the project root or resolvable from it: the classes of the
 * server-rendered document and the module that hydrates the pages Effect UI renders. The document's script is never
 * served; it is an entry so that the stylesheets only the server-rendered document uses join the page stylesheet.
 */
export interface BrowserEntries {
  readonly document: string;
  readonly hydrate: string;
}

/**
 * Source of the widget entry, relative to the project root or resolvable from it: the module that mounts the MCP Apps
 * widget, which the MCP server inlines into the HTML of its `ui://` resource. It builds apart from the page entries, to
 * a script and a stylesheet of its own.
 */
export interface WidgetEntry {
  readonly widget: string;
}

/**
 * One browser build: the expressions it replaces, its entries, the project root it resolves from and whether its output
 * is one script, with every dynamic import inlined, because the HTML it is embedded in has no URL to load chunks from.
 */
interface BrowserBuild {
  readonly define: {
    readonly [key: string]: string;
  };
  readonly entries: BrowserEntries | WidgetEntry;
  readonly isSingleScript: boolean;
  readonly root: string;
}

/**
 * The part of the bundler's output options that keeps a build to one script, or nothing for a build that splits shared
 * chunks.
 */
const singleScriptOutput = (isSingleScript: boolean) => {
  if (isSingleScript) {
    return {
      codeSplitting: false,
    };
  }

  return {};
};

/**
 * File name pattern of the page stylesheet, content-hashed so that its URL changes whenever its rules do.
 */
const STYLESHEET_FILE_NAMES = 'studio-[hash][extname]';

/**
 * Turns off the bundler's chunk optimizations, which move modules an entry shares with a chunk it imports lazily into
 * the entry chunk (`mergeCommonChunks`) or let the lazy chunk import them from the entry (`avoidRedundantChunkLoads`).
 * Either makes a lazy chunk import `./hydrate.js`, a URL other than the `?v=` URL the page loads the entry from, so the
 * browser would run the entry a second time. The shared modules go to a content-hashed shared chunk instead.
 */
const ENTRY_SAFE_CHUNKS = {
  chunkOptimization: false,
};

/**
 * A file the browser build emits: an entry or shared chunk, or an asset such as the stylesheet.
 */
export type BundleFile = Rolldown.OutputAsset | Rolldown.OutputChunk;

/**
 * Name of a browser build entry.
 */
export type BrowserEntry = keyof BrowserEntries | keyof WidgetEntry;

/**
 * The Vite config of one browser build: minified ES modules, stable entry names that keep their exports,
 * content-hashed shared chunks and one content-hashed stylesheet of every CSS module the entries import, scoped like
 * the Worker's. A relative base resolves the chunks a dynamic import preloads against the importing module, so they load
 * from the assets path the Worker serves them on. The build ignores the project config, so the Worker's plugins never
 * apply to browser code; the defines it needs are handed to it.
 */
const browserBuildConfig = ({ define, entries, isSingleScript, root }: BrowserBuild) => {
  const config: InlineConfig = {
    base: './',
    build: {
      cssCodeSplit: false,
      rolldownOptions: {
        experimental: ENTRY_SAFE_CHUNKS,
        input: {
          ...entries,
        },
        output: {
          assetFileNames: STYLESHEET_FILE_NAMES,
          chunkFileNames: 'shared-[hash].js',
          entryFileNames: '[name].js',
          ...singleScriptOutput(isSingleScript),
        },
        preserveEntrySignatures: 'exports-only',
      },
      target: 'es2022',
      write: false,
    },
    configFile: false,
    css: STUDIO_CSS,
    define,
    logLevel: 'warn',
    plugins: [studioCssModules()],
    root,
  };

  return config;
};

/**
 * Runs one in-memory Vite build of the browser entries with {@link browserBuildConfig}.
 */
const buildBrowserEntries = (browserBuild: BrowserBuild) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return BrowserBundleError.make({
        cause,
      });
    },
    try: () => {
      return build(browserBuildConfig(browserBuild));
    },
  });
};

/**
 * Output files of a browser build; only a watch-mode build would return no output.
 */
const bundleFiles = Effect.fn('bundleFiles')(function* (browserBuild: BrowserBuild) {
  const result = yield* buildBrowserEntries(browserBuild);

  if (!Predicate.hasProperty(result, 'output') || Array.isArray(result)) {
    return yield* BrowserBundleError.make({
      cause: result,
    });
  }

  return result.output;
});

/**
 * The page's browser build: what it replaces, its entries and the project root it resolves from.
 */
interface PageBundle {
  readonly define: BrowserBuild['define'];
  readonly entries: BrowserEntries;
  readonly root: string;
}

/**
 * The widget's browser build: what it replaces, its entry and the project root it resolves from.
 */
interface WidgetBundle {
  readonly define: BrowserBuild['define'];
  readonly entries: WidgetEntry;
  readonly root: string;
}

/**
 * Output files of the page build: the entries, the content-hashed shared chunks and the page stylesheet.
 */
export const bundleBrowserEntries = (pageBundle: PageBundle) => {
  return bundleFiles({
    ...pageBundle,
    isSingleScript: false,
  });
};

/**
 * Output files of the widget build: one script, `widget.js`, and the stylesheet of the CSS modules it imports, apart
 * from the page's files, since the MCP server inlines both into one HTML document.
 */
export const bundleWidgetEntry = (widgetBundle: WidgetBundle) => {
  return bundleFiles({
    ...widgetBundle,
    isSingleScript: true,
  });
};
