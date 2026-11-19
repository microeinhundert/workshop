import { Array, Effect, Predicate, Schema } from 'effect';
import { build, type Rolldown } from 'vite-plus';

import { STUDIO_CSS, studioCssModules } from '#scripts/vite/css-modules.ts';

/**
 * Project-relative sources of the browser build's entries: the boot loader, the hydrated Studio components and the
 * server-rendered document shell. The document's script is never served; it is an entry so that the stylesheets of
 * the components only the server renders join the page stylesheet.
 */
const BROWSER_ENTRIES = { boot: 'src/app/ui/entry.ts', document: 'src/shared/ui/studio-document.tsx', studio: 'src/app/ui/client-components.ts' };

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
export type BrowserEntry = keyof typeof BROWSER_ENTRIES;

/**
 * Vite failed to bundle the browser entries; `cause` carries its diagnostics or the unexpected build result.
 */
class BrowserBundleError extends Schema.TaggedError<BrowserBundleError, { readonly brand: unique symbol }>()('BrowserBundleError', { cause: Schema.Defect() }) {}

/**
 * Runs one in-memory Vite build of the browser entries: minified ES modules, stable entry names that keep their
 * exports (an application build would drop them, yet the boot script imports the hydrated components from the
 * Studio entry), content-hashed shared chunks and one content-hashed stylesheet of every CSS module the entries
 * import, scoped like the Worker's.
 * The build ignores the project config, so the Worker's plugins never apply to browser code.
 */
const buildBrowserEntries = (root: string) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return BrowserBundleError.make({ cause });
    },
    try: () => {
      return build({
        build: {
          cssCodeSplit: false,
          rolldownOptions: {
            input: BROWSER_ENTRIES,
            output: { assetFileNames: STYLESHEET_FILE_NAMES, chunkFileNames: 'shared-[hash].js', entryFileNames: '[name].js' },
            preserveEntrySignatures: 'exports-only',
          },
          target: 'es2022',
          write: false,
        },
        configFile: false,
        css: STUDIO_CSS,
        logLevel: 'warn',
        plugins: [studioCssModules()],
        resolve: { tsconfigPaths: true },
        root,
      });
    },
  });
};

/**
 * Output files of the browser build; only a watch-mode build would return no output.
 */
export const bundleBrowserEntries = Effect.fn('bundleBrowserEntries')(function* (root: string) {
  const result = yield* buildBrowserEntries(root);

  if (!Predicate.hasProperty(result, 'output') || Array.isArray(result)) {
    return yield* BrowserBundleError.make({ cause: result });
  }

  return result.output;
});
