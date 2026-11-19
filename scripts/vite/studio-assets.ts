import { Array, Effect, Option, Predicate, Record, Schema, String } from 'effect';
import { Digest } from 'effect/crypto';
import { build, type Plugin, type Rolldown, type ViteDevServer } from 'vite-plus';

import { STUDIO_CSS, studioCssModules } from '#scripts/vite/css-modules.ts';

/**
 * Virtual module id through which the Worker imports its compiled browser assets.
 */
const STUDIO_ASSETS_MODULE = 'studio:assets';

/**
 * Vite-internal id of the virtual module; the `\0` prefix keeps other plugins from treating it as a file.
 */
const RESOLVED_STUDIO_ASSETS_MODULE = `\0${STUDIO_ASSETS_MODULE}`;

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
 * Length of the hex digest prefix used as the asset version.
 */
const VERSION_LENGTH = 16;

/**
 * Encodes one value as a JSON literal, which is also valid JavaScript source.
 */
const encodeText = Schema.encodeEffect(Schema.fromJsonString(Schema.String));

/**
 * Encodes named file contents as a JSON object literal.
 */
const encodeFiles = Schema.encodeEffect(Schema.fromJsonString(Schema.Record(Schema.String, Schema.String)));

/**
 * Contents of one output file: a chunk's code or an asset's source text.
 */
const contentsOf = (file: Rolldown.OutputAsset | Rolldown.OutputChunk) => {
  if (file.type === 'chunk') {
    return file.code;
  }

  if (String.isString(file.source)) {
    return file.source;
  }

  return new TextDecoder().decode(file.source);
};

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
const bundleBrowserEntries = Effect.fn('bundleBrowserEntries')(function* (root: string) {
  const result = yield* buildBrowserEntries(root);

  if (!Predicate.hasProperty(result, 'output') || Array.isArray(result)) {
    return yield* BrowserBundleError.make({ cause: result });
  }

  return result.output;
});

/**
 * Content hash of the build's files, used as the asset version that busts browser caches on every change.
 */
const hashFiles = Effect.fn('hashFiles')(function* (files: readonly (Rolldown.OutputAsset | Rolldown.OutputChunk)[]) {
  const digest = yield* Digest.Digest;
  const hex = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(Array.join(Array.map(files, contentsOf), '\n')));

  return String.takeLeft(hex, VERSION_LENGTH);
});

/**
 * Code of the entry chunk with the given entry name, or empty when the bundle has none.
 */
const entryCode = (files: readonly (Rolldown.OutputAsset | Rolldown.OutputChunk)[], name: keyof typeof BROWSER_ENTRIES) => {
  return Option.match(
    Array.findFirst(files, (file) => {
      return file.type === 'chunk' && file.isEntry && file.name === name;
    }),
    {
      onNone: () => {
        return '';
      },
      onSome: contentsOf,
    },
  );
};

/**
 * Whether an output file is served below `/assets/` by its file name: a shared chunk or the stylesheet.
 */
const isServedFile = (file: Rolldown.OutputAsset | Rolldown.OutputChunk) => {
  return file.type === 'asset' || !file.isEntry;
};

/**
 * Contents of every shared chunk and the stylesheet keyed by file name, as the Worker serves them below `/assets/`.
 */
const servedFiles = (files: readonly (Rolldown.OutputAsset | Rolldown.OutputChunk)[]) => {
  return Record.fromEntries(
    Array.map(Array.filter(files, isServedFile), (file) => {
      return [file.fileName, contentsOf(file)] as const;
    }),
  );
};

/**
 * File name of the page stylesheet, or empty when no entry imports any CSS.
 */
const stylesheetName = (files: readonly (Rolldown.OutputAsset | Rolldown.OutputChunk)[]) => {
  return Option.match(
    Array.findFirst(files, (file) => {
      return file.type === 'asset' && String.endsWith('.css')(file.fileName);
    }),
    {
      onNone: () => {
        return '';
      },
      onSome: (file) => {
        return file.fileName;
      },
    },
  );
};

/**
 * Compiles the browser entries and renders them as the JavaScript source of the `studio:assets` module.
 */
const compileStudioAssets = Effect.fn('compileStudioAssets')(function* (root: string) {
  const files = yield* bundleBrowserEntries(root);
  const version = yield* hashFiles(files);

  const [assetVersion, browserBoot, browserFiles, browserScript, stylesheet] = yield* Effect.all(
    [encodeText(version), encodeText(entryCode(files, 'boot')), encodeFiles(servedFiles(files)), encodeText(entryCode(files, 'studio')), encodeText(stylesheetName(files))],
    { concurrency: 'unbounded' },
  );

  return Array.join(
    [
      `export const assetVersion = ${assetVersion};`,
      `export const browserBoot = ${browserBoot};`,
      `export const browserFiles = ${browserFiles};`,
      `export const browserScript = ${browserScript};`,
      `export const stylesheet = ${stylesheet};`,
    ],
    '\n',
  );
});

/**
 * Reloads the virtual module in every environment that loaded it, so its next import recompiles the browser bundle.
 */
const reloadStudioAssets = (server: ViteDevServer) => {
  for (const environment of Record.values(server.environments)) {
    const module = environment.moduleGraph.getModuleById(RESOLVED_STUDIO_ASSETS_MODULE);

    if (module !== undefined) {
      void environment.reloadModule(module);
    }
  }
};

/**
 * Serves the compiled browser bundle and its stylesheet to the Worker as the virtual `studio:assets` module.
 * The Worker embeds them, so the deployment is the single `dist/server/index.js` module. In development,
 * any source edit reloads the module, which recompiles the bundle on its next import.
 */
export const studioAssets = (): Plugin => {
  let root = '';

  return {
    configResolved: (config) => {
      root = config.root;
    },
    configureServer: (server) => {
      server.watcher.on('change', (file) => {
        if (String.startsWith(`${root}/src/`)(file)) {
          reloadStudioAssets(server);
        }
      });
    },
    load: (id): null | Promise<string> => {
      if (id !== RESOLVED_STUDIO_ASSETS_MODULE) {
        return null;
      }

      return Effect.runPromise(compileStudioAssets(root).pipe(Effect.provide(Digest.layerWebCrypto)));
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
