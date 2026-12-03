import { Array, Effect, pipe, Predicate, Record, String } from 'effect';
import { build, type InlineConfig, type Rolldown } from 'vite-plus';

import { BrowserBundleError, BrowserModuleKeptOut } from '#src/app/vite/browser-bundle-failures.ts';
import { type ModuleSizes, moduleSizes, OUT_DIR } from '#src/app/vite/bundle-modules.ts';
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
 * A module the browser bundle must not hold, and why: a dependency's by its path below `node_modules/`
 * (`effect/dist/ByteSize.js`), one of the project's by its path relative to the project root.
 */
export interface KeptOutModule {
  readonly module: string;
  readonly reason: string;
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
 * One browser build: the expressions it replaces, its entries, whether it minifies its code, the project root it
 * resolves from and whether its output is one script, with every dynamic import inlined, because the HTML it is
 * embedded in has no URL to load chunks from.
 */
interface BrowserBuild {
  readonly define: {
    readonly [key: string]: string;
  };
  readonly entries: BrowserEntries | WidgetEntry;
  readonly isMinified: boolean;
  readonly isSingleScript: boolean;
  readonly root: string;
}

/**
 * File name pattern of the page stylesheet, content-hashed so that its URL changes whenever its rules do.
 */
const STYLESHEET_FILE_NAMES = 'studio-[hash][extname]';

/**
 * Source maps of the chunks, which the build hands over without naming them in the code, so the chunks the browser
 * loads stay as they are; {@link moduleSizes} reads them, and the map files are dropped from the bundle's files.
 */
const MEASURED_SOURCE_MAPS = 'hidden';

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
 * The constructors that only build a value from their arguments, which the bundler takes as free of side effects: a
 * top-level table, schema or constant of a module the browser imports that nothing reads is dropped instead of kept for
 * an effect the bundler cannot rule out (#853, #887, #931): Effect's schema constructors, `flow`, and the Site's schema
 * helpers `addressedInput` and `shownInput`. The bundler applies the list to every call of these names, in function
 * bodies too, so it holds exact constructors only, never a whole namespace: `Array` would take `Array.forEach`,
 * whose calls are their side effects, and dropping those broke the snapshot gallery's layout. It matches a call by the
 * name it resolves to: `LookupTable.make` is a method of an object, but `Schema.Struct` of `effect`'s `Schema`
 * namespace resolves to the module's own `Struct`, so Effect's constructors are listed by their declared names too
 * (`ArraySchema` is `Schema.Array`). A listed name also covers the calls of its members (`Struct` would take
 * `Struct.map(…)`), so the Site's `tests/tooling/vite/browser-bundle.test.ts` fails on any declaration of a bare name in
 * its bundle that was not reviewed as a pure constructor, and on any call of a member of an object so named; today the
 * bundle declares each only in Effect's own modules and the Site's two helpers and calls no such member, since a namespace's members are resolved
 * to their own names (`Struct.map` of `effect/Struct` is rendered as `map`); the same suite also fails on a call made
 * for its side effects alone in the source of a bundled module that a listed name would drop. `Struct` saves 148 B
 * gzipped. `Option` and `Record` stay out: a listed `Option` drops every `Option.match(…, { onSome: … })` statement,
 * such as the one of `@microeinhundert/studio-ui`'s `modal/inert-page.ts` that lifts the page's `inert` when a modal closes, so the
 * Snapshot Finder's notices dialog no longer gave focus back to its button (#938). A call that may throw on bad input
 * (`zoneMakeNamedUnsafe`) is dropped only where its value is never read. What the list cannot name, a call on a schema
 * (`.pipe`, `.mapFields`), `Struct.assign`, `Effect.succeed`, `Schema.Option`, `Array.map` over a constant and `new
 * Intl.DateTimeFormat`, carries its own `/* @__PURE__ *\/` comment in the Site's and its packages' sources (#931; the
 * house lint allows that one inline comment): each such call of a top-level declaration, and each call among its
 * arguments, since an unannotated argument call keeps the statement. They saved 517 B gzipped. What stays are the
 * statements that read a property or spread an object (`{ ...CARD_FIELDS }`), whose getters the bundler cannot rule
 * out, and the side effects the page needs.
 */
export const PURE_CONSTRUCTORS = [
  'addressedInput',
  'ArraySchema',
  'brand',
  'DateTime.zoneMakeNamedUnsafe',
  'decodeTo',
  'Duration.seconds',
  'flow',
  'fromFormData',
  'fromJsonString',
  'Literal',
  'Literals',
  'LookupTable.make',
  'OptionFromOptionalKey',
  'optionalKey',
  'RedactedFromValue',
  'Schema.Literals',
  'Schema.Struct',
  'Schema.Union',
  'seconds',
  'shownInput',
  'Struct',
  'TaggedError',
  'toType',
  'Union',
  'withConstructorDefault',
  'withDecodingDefaultKey',
  'zoneMakeNamedUnsafe',
];

/**
 * How the browser build tree-shakes: with the calls of {@link PURE_CONSTRUCTORS} free of side effects.
 */
const BROWSER_TREESHAKE = {
  manualPureFunctions: PURE_CONSTRUCTORS,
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
 * The bundler's output options of a build: stable entry names, content-hashed shared chunks and stylesheet, and, for a
 * build kept to one script, no shared chunks at all.
 */
const browserOutput = (isSingleScript: boolean) => {
  const output = {
    assetFileNames: STYLESHEET_FILE_NAMES,
    chunkFileNames: 'shared-[hash].js',
    entryFileNames: '[name].js',
  };

  if (isSingleScript) {
    return {
      ...output,
      codeSplitting: false,
    };
  }

  return output;
};

/**
 * The Vite config of one browser build: ES modules, minified unless the build is read rather than served, stable entry names that keep their exports,
 * content-hashed shared chunks and one content-hashed stylesheet of every CSS module the entries import, scoped like
 * the Worker's. A relative base resolves the chunks a dynamic import preloads against the importing module, so they load
 * from the assets path the Worker serves them on. The build ignores the project config, so the Worker's plugins never
 * apply to browser code; the defines it needs are handed to it. Every chunk carries a hidden source map, by which the
 * size of each module is measured in the final code.
 */
const browserBuildConfig = ({ define, entries, isMinified, isSingleScript, root }: BrowserBuild) => {
  const config: InlineConfig = {
    base: './',
    build: {
      cssCodeSplit: false,
      minify: isMinified,
      outDir: OUT_DIR,
      rolldownOptions: {
        experimental: ENTRY_SAFE_CHUNKS,
        input: {
          ...entries,
        },
        output: browserOutput(isSingleScript),
        preserveEntrySignatures: 'exports-only',
        treeshake: BROWSER_TREESHAKE,
      },
      sourcemap: MEASURED_SOURCE_MAPS,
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
 * Fails naming every module kept out of the bundle that the bundle holds, with its reason.
 */
const refuseKeptOutModules = Effect.fn('refuseKeptOutModules')(function* (sizes: ModuleSizes, keptOut: readonly KeptOutModule[]) {
  const held = Array.filter(keptOut, ({ module }) => {
    return Record.has(sizes, module);
  });

  if (Array.isReadonlyArrayNonEmpty(held)) {
    const lines = Array.map(held, ({ module, reason }) => {
      return `${module}: ${reason}`;
    });

    return yield* BrowserModuleKeptOut.make({
      message: `The browser bundle holds modules kept out of it:\n${Array.join(lines, '\n')}`,
    });
  }

  return yield* Effect.void;
});

/**
 * Whether an output file is a source map, which only measures the bundle and is never served.
 */
const isSourceMap = (file: BundleFile) => {
  return file.type === 'asset' && pipe(file.fileName, String.endsWith('.map'));
};

/**
 * The output files a browser build serves: every file but the source maps.
 */
const servedOutput = (files: readonly BundleFile[]) => {
  return Array.filter(files, Predicate.not(isSourceMap));
};

/**
 * A browser build: the files it emits and the size of every module they hold, by its name.
 */
export interface BrowserBundle {
  readonly files: readonly BundleFile[];
  readonly sizes: ModuleSizes;
}

/**
 * Output files of a browser build, with its chunks' source maps, which only measure it; only a watch-mode build would
 * return no output.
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
 * The page's browser build: what it replaces, its entries, the modules it must not hold and the project root it
 * resolves from.
 */
interface PageBundle {
  readonly define: BrowserBuild['define'];
  readonly entries: BrowserEntries;
  readonly keptOut: readonly KeptOutModule[];
  readonly root: string;
}

/**
 * The widget's browser build: what it replaces, its entry, the modules it must not hold and the project root it
 * resolves from.
 */
interface WidgetBundle {
  readonly define: BrowserBuild['define'];
  readonly entries: WidgetEntry;
  readonly keptOut: readonly KeptOutModule[];
  readonly root: string;
}

/**
 * The page build: its output files (the entries, the content-hashed shared chunks and the page stylesheet) and the size
 * of every module they hold, measured once. Fails when the bundle holds a module kept out of it.
 */
export const bundleBrowserEntries = Effect.fn('bundleBrowserEntries')(function* ({ define, entries, keptOut, root }: PageBundle) {
  const files = yield* bundleFiles({
    define,
    entries,
    isMinified: true,
    isSingleScript: false,
    root,
  });

  const sizes = yield* moduleSizes(files, root);

  yield* refuseKeptOutModules(sizes, keptOut);

  const bundle: BrowserBundle = {
    files: servedOutput(files),
    sizes,
  };

  return bundle;
});

/**
 * Output files of the widget build: one script, `widget.js`, and the stylesheet of the CSS modules it imports, apart
 * from the page's files, since the MCP server inlines both into one HTML document. The widget is browser code too, so
 * it fails like the page build when it holds a module kept out of the browser.
 */
export const bundleWidgetEntry = Effect.fn('bundleWidgetEntry')(function* ({ define, entries, keptOut, root }: WidgetBundle) {
  const files = yield* bundleFiles({
    define,
    entries,
    isMinified: true,
    isSingleScript: true,
    root,
  });

  const sizes = yield* moduleSizes(files, root);

  yield* refuseKeptOutModules(sizes, keptOut);

  return servedOutput(files);
});

/**
 * The page build a reader looks into: what it replaces, its entries and the project root it resolves from.
 */
export interface UnminifiedBundle {
  readonly define: BrowserBuild['define'];
  readonly entries: BrowserEntries;
  readonly root: string;
}

/**
 * A build of the page entries a reader looks into: {@link bundleUnminifiedEntries}, or a stand-in for it in a test of the
 * tooling that reads the build.
 */
export type UnminifiedBuild = (bundle: UnminifiedBundle) => Effect.Effect<readonly BundleFile[], BrowserBundleError>;

/**
 * The page build as a reader looks into it: the page build's config, with its tree-shaking and its pure constructors,
 * but its code left unminified, each top-level statement on lines of its own under the names its source gives it. For
 * tooling that reads what the bundle keeps (the browser tests' `bundle-leftovers`), never for serving.
 */
export const bundleUnminifiedEntries = Effect.fn('bundleUnminifiedEntries')(function* ({ define, entries, root }: UnminifiedBundle) {
  const files = yield* bundleFiles({
    define,
    entries,
    isMinified: false,
    isSingleScript: false,
    root,
  });

  return servedOutput(files);
});
