import { NodeServices } from '@effect/platform-node';
import { describe, layer } from '@effect/vitest';
import { Array, Effect, Exit, FileSystem, HashMap, Option, Path, Schema, String } from 'effect';
import { Base64 } from 'effect/encoding';
import { expect } from 'vite-plus/test';

import { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import { ORIGIN, OWNER } from '#tests/helpers/addresses.ts';
import type worker from '@/app/worker';

/**
 * Response facts of one compiled browser module.
 */
interface BrowserModule {
  readonly contentType: null | string;
  readonly status: number;
  readonly url: string;
}

/**
 * The built Worker module's namespace, typed by its source entry.
 */
interface WorkerBundle {
  readonly default: typeof worker;
}

/**
 * Browser entry modules every Studio page loads.
 */
const ENTRY_MODULES = [`${ORIGIN}/assets/boot.js`, `${ORIGIN}/assets/studio.js`];

/**
 * The page's link to its content-hashed stylesheet, which carries the CSP nonce.
 */
const STYLESHEET_LINK = /<link href="(?<href>\/assets\/studio-[\w-]+\.css)" nonce="[^"]+" rel="stylesheet"/u;

/**
 * Relative static import inside a compiled browser module.
 */
const RELATIVE_MODULE_IMPORT = /\bfrom\s*["'](?<specifier>\.\/[^"']+)["']/gu;

/**
 * Parses the hosting manifest, failing when it is not JSON.
 */
const decodeManifest = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Json));

/**
 * Shape of the deployed server module that hosting relies on: a default export with a fetch handler.
 */
const DeployedModule = Schema.Struct({
  default: Schema.optional(Schema.Struct({ fetch: Schema.optional(Schema.Unknown) })),
});

/**
 * Reads a file of the project root as text.
 */
const readProjectFile = Effect.fn('readProjectFile')(function* (relativePath: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.resolve(import.meta.dirname, '..', '..', relativePath));
});

/**
 * Loads the built Worker module itself, never the source the alias points at.
 */
const builtWorker = Effect.promise<WorkerBundle>(() => {
  return import(new URL('../../dist/server/index.js', import.meta.url).href);
});

/**
 * Fetches a URL from the built Worker over fresh in-memory storage.
 */
const fetchBuilt = Effect.fn('fetchBuilt')(function* (request: Request) {
  const bundle = yield* builtWorker;

  return yield* Effect.promise(() => {
    return bundle.default.fetch(request, { BUCKET: new MemoryBucket() });
  });
});

/**
 * Reads a response body as text.
 */
const responseText = (response: Response) => {
  return Effect.promise(() => {
    return response.text();
  });
};

/**
 * Loads one browser module from the built Worker and the absolute URLs of the relative modules it imports.
 */
const loadBrowserModule = Effect.fn('loadBrowserModule')(function* (url: string) {
  const response = yield* fetchBuilt(new Request(url));

  const source = yield* responseText(response);

  const imports = Array.map(Array.fromIterable(String.matchAll(RELATIVE_MODULE_IMPORT)(source)), (match) => {
    return new URL(match.groups?.specifier ?? '', url).href;
  });

  const module: BrowserModule = { contentType: response.headers.get('content-type'), status: response.status, url };

  return { imports, module };
});

/**
 * Follows relative browser module imports depth first from the pending URLs, recording each response once.
 */
const crawlFrom = (pending: readonly string[], visited: HashMap.HashMap<string, BrowserModule>): Effect.Effect<HashMap.HashMap<string, BrowserModule>> => {
  return Effect.gen(function* () {
    if (!Array.isReadonlyArrayNonEmpty(pending)) {
      return visited;
    }

    const url = Array.lastNonEmpty(pending);
    const rest = Array.initNonEmpty(pending);

    if (HashMap.has(visited, url)) {
      return yield* crawlFrom(rest, visited);
    }

    const { imports, module } = yield* loadBrowserModule(url);

    return yield* crawlFrom(Array.appendAll(rest, imports), HashMap.set(visited, url, module));
  });
};

/**
 * Every browser module reachable from the entry modules.
 */
const crawlBrowserModules = Effect.gen(function* () {
  const visited = yield* crawlFrom(ENTRY_MODULES, HashMap.empty());

  return Array.fromIterable(HashMap.values(visited));
});

/**
 * Whether a crawled module failed to load as JavaScript.
 */
const isUnavailable = (module: BrowserModule) => {
  const isJavaScript = Option.exists(Option.fromNullishOr(module.contentType), String.includes('javascript'));

  return module.status !== 200 || !isJavaScript;
};

layer(NodeServices.layer)((it) => {
  describe('Deployment artifact', () => {
    it.effect('contains a valid hosting manifest', () => {
      return Effect.gen(function* () {
        const manifest = yield* readProjectFile('dist/.openai/hosting.json');
        const decoded = yield* Effect.exit(decodeManifest(manifest));
        expect(Exit.isSuccess(decoded)).toBe(true);
      });
    });

    it.effect('exports a Worker fetch handler as an ES module', () => {
      return Effect.gen(function* () {
        const source = yield* readProjectFile('dist/server/index.js');

        const namespace: unknown = yield* Effect.promise(() => {
          return import(`data:text/javascript;base64,${Base64.encode(source)}`);
        });

        const deployed = yield* Schema.decodeUnknownEffect(DeployedModule)(namespace);
        expect(deployed.default?.fetch).toBeTypeOf('function');
      });
    });
  });

  describe('Compiled Studio pages', () => {
    it.effect.each(['/connect', '/generations'])('renders the Remix page and compiled asset link for %s', (path) => {
      return Effect.gen(function* () {
        const response = yield* fetchBuilt(new Request(ORIGIN + path, { headers: { 'oai-authenticated-user-id': OWNER } }));
        expect(response.status).toBe(200);

        const html = yield* responseText(response);

        expect(html).toMatch(/^<!DOCTYPE html>/iu);
        expect(html).toMatch(STYLESHEET_LINK);
        expect(html).toMatch(/src="\/assets\/boot\.js\?v=/u);
        expect(html).not.toMatch(/__PAGE_(?:SCRIPT|STYLES)__/u);
      });
    });
  });

  describe('Compiled stylesheet', () => {
    it.effect('serves the stylesheet a page links as cacheable CSS with the design tokens', () => {
      return Effect.gen(function* () {
        const page = yield* fetchBuilt(new Request(`${ORIGIN}/connect`, { headers: { 'oai-authenticated-user-id': OWNER } }));
        const html = yield* responseText(page);

        const href = yield* Effect.fromOption(
          Option.flatMapNullishOr(String.match(STYLESHEET_LINK)(html), (match) => {
            return match.groups?.href;
          }),
        );

        const response = yield* fetchBuilt(new Request(ORIGIN + href));
        const stylesheet = yield* responseText(response);
        expect(response.status).toBe(200);
        expect(response.headers.get('content-type')).toMatch(/^text\/css/u);
        expect(response.headers.get('cache-control')).toContain('immutable');
        expect(stylesheet).toContain('@layer tokens');
      });
    });
  });

  describe('Compiled browser modules', () => {
    it.effect.each(['Connection', 'Gallery', 'Group', 'Result'])('exports the hydrated %s component from the Studio script', (name) => {
      return Effect.gen(function* () {
        const response = yield* fetchBuilt(new Request(`${ORIGIN}/assets/studio.js`));
        const source = yield* responseText(response);
        expect(source).toMatch(new RegExp(`export\\{[^}]*\\b${name}\\b[^}]*\\}`, 'u'));
      });
    });

    it.effect('serves every compiled browser module dependency', () => {
      return Effect.gen(function* () {
        const modules = yield* crawlBrowserModules;
        expect(
          Array.map(modules, (module) => {
            return module.url;
          }),
        ).toStrictEqual(expect.arrayContaining(ENTRY_MODULES));
        expect(Array.filter(modules, isUnavailable)).toStrictEqual([]);
      });
    });
  });
});
