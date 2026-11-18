import { Array, Effect, Option, Predicate, Record, Schema, String } from 'effect';
import { Digest } from 'effect/crypto';
import { build, type Plugin, type Rolldown, type ViteDevServer } from 'vite-plus';

/**
 * Virtual module id through which the Worker imports its compiled browser assets.
 */
const STUDIO_ASSETS_MODULE = 'studio:assets';

/**
 * Vite-internal id of the virtual module; the `\0` prefix keeps other plugins from treating it as a file.
 */
const RESOLVED_STUDIO_ASSETS_MODULE = `\0${STUDIO_ASSETS_MODULE}`;

/**
 * Project-relative sources of the two browser entries: the boot loader and the hydrated Studio components.
 */
const BROWSER_ENTRIES = { boot: 'src/app/ui/entry.ts', studio: 'src/app/ui/client-components.ts' };

/**
 * Project-relative source of every stylesheet the Worker inlines into a page, by its name in the `styles` export.
 */
const STYLE_SOURCES = {
  connection: 'src/features/connections/ui/connection.css',
  gallery: 'src/features/generations/ui/gallery.css',
  group: 'src/features/generations/ui/group.css',
  result: 'src/features/results/ui/result.css',
  shared: 'src/shared/ui/shared.css',
};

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
 * Compiled JavaScript of one chunk.
 */
const codeOf = (chunk: Rolldown.OutputChunk) => {
  return chunk.code;
};

/**
 * Result of a Vite build: its output, or a watcher in watch mode.
 */
type BrowserBuild = Awaited<ReturnType<typeof build>>;

/**
 * Vite failed to bundle the browser entries; `cause` carries its diagnostics or the unexpected build result.
 */
class BrowserBundleError extends Schema.TaggedError<BrowserBundleError, { readonly brand: unique symbol }>()('BrowserBundleError', { cause: Schema.Defect() }) {}

/**
 * Runs one in-memory Vite build of the browser entries: minified ES modules, stable entry names and content-hashed shared chunks.
 * The build ignores the project config, so the Worker's plugins never apply to browser code.
 */
const buildBrowserEntries = (root: string) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return BrowserBundleError.make({ cause });
    },
    try: (): PromiseLike<BrowserBuild> => {
      return build({
        build: {
          rolldownOptions: { input: BROWSER_ENTRIES, output: { chunkFileNames: 'shared-[hash].js', entryFileNames: '[name].js' } },
          target: 'es2022',
          write: false,
        },
        configFile: false,
        logLevel: 'warn',
        resolve: { tsconfigPaths: true },
        root,
      });
    },
  });
};

/**
 * Compiled JavaScript chunks of the browser entries; only a watch-mode build would return no output.
 */
const bundleBrowserEntries = Effect.fn('bundleBrowserEntries')(function* (root: string) {
  const result = yield* buildBrowserEntries(root);

  if (!Predicate.hasProperty(result, 'output') || Array.isArray(result)) {
    return yield* BrowserBundleError.make({ cause: result });
  }

  return Array.filter(result.output, (file): file is Rolldown.OutputChunk => {
    return file.type === 'chunk';
  });
});

/**
 * Content hash of the compiled chunks, used as the asset version that busts browser caches on every change.
 */
const hashChunks = Effect.fn('hashChunks')(function* (chunks: readonly Rolldown.OutputChunk[]) {
  const digest = yield* Digest.Digest;
  const hex = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(Array.join(Array.map(chunks, codeOf), '\n')));

  return String.takeLeft(hex, VERSION_LENGTH);
});

/**
 * Code of the entry chunk with the given entry name, or empty when the bundle has none.
 */
const entryCode = (chunks: readonly Rolldown.OutputChunk[], name: keyof typeof BROWSER_ENTRIES) => {
  return Option.match(
    Array.findFirst(chunks, (chunk) => {
      return chunk.isEntry && chunk.name === name;
    }),
    {
      onNone: () => {
        return '';
      },
      onSome: codeOf,
    },
  );
};

/**
 * Code of every shared chunk keyed by its file name, as the Worker serves them below `/assets/`.
 */
const sharedChunks = (chunks: readonly Rolldown.OutputChunk[]) => {
  const shared = Array.filter(chunks, (chunk) => {
    return !chunk.isEntry;
  });

  return Record.fromEntries(
    Array.map(shared, (chunk) => {
      return [chunk.fileName, chunk.code] as const;
    }),
  );
};

/**
 * Import statements that load each stylesheet as a processed CSS string through Vite's `?inline` query.
 */
const styleImports = (root: string) => {
  return Effect.forEach(
    Record.toEntries(STYLE_SOURCES),
    ([name, source]) => {
      return Effect.map(encodeText(`${root}/${source}?inline`), (specifier) => {
        return `import ${name} from ${specifier};`;
      });
    },
    { concurrency: 'unbounded' },
  );
};

/**
 * Compiles the browser entries and renders them, with the stylesheets, as the JavaScript source of the `studio:assets` module.
 */
const compileStudioAssets = Effect.fn('compileStudioAssets')(function* (root: string) {
  const chunks = yield* bundleBrowserEntries(root);
  const version = yield* hashChunks(chunks);
  const imports = yield* styleImports(root);

  const [assetVersion, browserBoot, browserChunks, browserScript] = yield* Effect.all(
    [encodeText(version), encodeText(entryCode(chunks, 'boot')), encodeFiles(sharedChunks(chunks)), encodeText(entryCode(chunks, 'studio'))],
    { concurrency: 'unbounded' },
  );

  return Array.join(
    [
      ...imports,
      `export const assetVersion = ${assetVersion};`,
      `export const browserBoot = ${browserBoot};`,
      `export const browserChunks = ${browserChunks};`,
      `export const browserScript = ${browserScript};`,
      `export const styles = { ${Array.join(Record.keys(STYLE_SOURCES), ', ')} };`,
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
 * Serves the compiled browser bundle and stylesheets to the Worker as the virtual `studio:assets` module.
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
