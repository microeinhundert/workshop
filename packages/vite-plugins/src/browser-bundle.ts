import { Array, Effect, Predicate, Schema } from 'effect';
import { build, type InlineConfig, type Rolldown } from 'vite-plus';

import { STUDIO_CSS, studioCssModules } from '#src/css-modules.ts';

/**
 * Sources of the browser build's entries, relative to the project root or resolvable from it: the boot loader, the
 * hydrated components, the server-rendered document shell and the module that hydrates the pages Effect UI renders.
 * The document's script is never served; it is an entry so that the stylesheets of the components only the server
 * renders join the page stylesheet.
 */
export interface BrowserEntries {
  readonly boot: string;
  readonly document: string;
  readonly hydrate: string;
  readonly studio: string;
}

/**
 * One browser build: the project root it resolves from and its entries.
 */
interface BrowserBuild {
  readonly entries: BrowserEntries;
  readonly root: string;
}

/**
 * File name pattern of the page stylesheet, content-hashed so that its URL changes whenever its rules do.
 */
const STYLESHEET_FILE_NAMES = 'studio-[hash][extname]';

/**
 * A file the browser build emits: an entry or shared chunk, or an asset such as the stylesheet.
 */
export type BundleFile = Rolldown.OutputAsset | Rolldown.OutputChunk;

/**
 * Name of a browser build entry.
 */
export type BrowserEntry = keyof BrowserEntries;

/**
 * Vite failed to bundle the browser entries; `cause` carries its diagnostics or the unexpected build result.
 */
class BrowserBundleError extends Schema.TaggedError<
  BrowserBundleError,
  {
    readonly brand: unique symbol;
  }
>()('BrowserBundleError', {
  cause: Schema.Defect(),
}) {}

/**
 * The Vite config of one browser build: minified ES modules, stable entry names that keep their exports (an
 * application build would drop them, yet the boot script imports the hydrated components from the Studio entry),
 * content-hashed shared chunks and one content-hashed stylesheet of every CSS module the entries import, scoped like
 * the Worker's. A relative base resolves the chunks a dynamic import preloads against the importing module, so they load
 * from the assets path the Worker serves them on. The build ignores the project config, so the Worker's plugins never
 * apply to browser code.
 */
const browserBuildConfig = ({ entries, root }: BrowserBuild) => {
  const config: InlineConfig = {
    base: './',
    build: {
      cssCodeSplit: false,
      rolldownOptions: {
        input: {
          ...entries,
        },
        output: {
          assetFileNames: STYLESHEET_FILE_NAMES,
          chunkFileNames: 'shared-[hash].js',
          entryFileNames: '[name].js',
        },
        preserveEntrySignatures: 'exports-only',
      },
      target: 'es2022',
      write: false,
    },
    configFile: false,
    css: STUDIO_CSS,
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
 * Output files of the browser build; only a watch-mode build would return no output.
 */
export const bundleBrowserEntries = Effect.fn('bundleBrowserEntries')(function* (browserBuild: BrowserBuild) {
  const result = yield* buildBrowserEntries(browserBuild);

  if (!Predicate.hasProperty(result, 'output') || Array.isArray(result)) {
    return yield* BrowserBundleError.make({
      cause: result,
    });
  }

  return result.output;
});
