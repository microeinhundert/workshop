import type { D1Database } from '@cloudflare/workers-types';
import { NodeServices } from '@effect/platform-node';
import { assert, describe, layer } from '@effect/vitest';
import { assertTrue } from '@effect/vitest/utils';
import { Array, type Cause, Context, Duration, Effect, FileSystem, HashMap, Layer, Option, Path, Result, Schema, String } from 'effect';
import { Base64 } from 'effect/encoding';
import { Url } from 'effect/http';

import type worker from '#src/app/worker.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';
import { ORIGIN, OWNER } from '#tests/helpers/addresses.ts';
import { localD1 } from '#tests/helpers/local-d1.ts';
import { MemoryBucket } from '#tests/helpers/memory-bucket.ts';
import { responseText } from '#tests/helpers/response-bodies.ts';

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
 * Browser entry modules the Studio pages load: the Remix pages' boot and Studio scripts and the script that hydrates
 * the pages Effect UI renders.
 */
const ENTRY_MODULES = [`${ORIGIN}/assets/boot.js`, `${ORIGIN}/assets/hydrate.js`, `${ORIGIN}/assets/studio.js`];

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
  default: Schema.optional(
    Schema.Struct({
      fetch: Schema.optional(Schema.Unknown),
    }),
  ),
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
const loadBuiltWorker = Effect.flatMap(Effect.fromResult(Url.fromString('../../dist/server/index.js', import.meta.url)), (url) => {
  return Effect.promise<WorkerBundle>(() => {
    return import(url.href);
  });
});

/**
 * The token the suite's Worker accepts for its schema migration endpoint.
 */
const MIGRATION_TOKEN = 'artifact-migration-token';

/**
 * The built Worker and the local D1 database it stores records in, shared by every check of the suite.
 */
interface LoadedWorker {
  readonly bundle: WorkerBundle;
  readonly database: D1Database;
}

/**
 * The built Worker, loaded once for every check of the suite.
 */
class BuiltWorker extends Context.Service<BuiltWorker, LoadedWorker>()('@studio/site/tests/app/worker.artifact.test/BuiltWorker') {}

/**
 * The bindings of one request: the suite's database and fresh in-memory blob storage.
 */
const bindingsOf = (database: D1Database) => {
  return {
    BUCKET: new MemoryBucket(),
    DB: database,
    MIGRATION_TOKEN,
  };
};

/**
 * Loads the built Worker over a fresh local D1 database and has it migrate that database, so its module, its
 * application and its schema are ready before the first case.
 */
const builtWorkerLayer = Layer.effect(
  BuiltWorker,
  Effect.gen(function* () {
    const bundle = yield* loadBuiltWorker;
    const database = yield* localD1;

    const migration = yield* Effect.promise(() => {
      return bundle.default.fetch(
        new Request(ORIGIN + studioRoutes.admin.migrate.href(), {
          headers: {
            'studio-migration-token': MIGRATION_TOKEN,
          },
          method: 'POST',
        }),
        bindingsOf(database),
      );
    });

    assert.strictEqual(migration.status, 200);

    return {
      bundle,
      database,
    };
  }),
);

/**
 * How long the suite waits for the built Worker. Loading the bundle and composing its application take a fraction of
 * a second alone, but more than a case's 5 seconds on a two-core CI runner that is running other suites.
 */
const WORKER_LOAD_TIMEOUT = Duration.minutes(2);

/**
 * Fetches a URL from the built Worker over the suite's database and fresh in-memory blob storage.
 */
const fetchBuilt = Effect.fn('fetchBuilt')(function* (request: Request) {
  const { bundle, database } = yield* BuiltWorker;

  return yield* Effect.promise(() => {
    return bundle.default.fetch(request, bindingsOf(database));
  });
});

/**
 * Fetches a Studio page from the built Worker as its signed-in owner.
 */
const fetchPage = (path: string) => {
  return fetchBuilt(
    new Request(ORIGIN + path, {
      headers: {
        'oai-authenticated-user-id': OWNER,
      },
    }),
  );
};

/**
 * Loads one browser module from the built Worker and the absolute URLs of the relative modules it imports.
 */
const loadBrowserModule = Effect.fn('loadBrowserModule')(function* (url: string) {
  const response = yield* fetchBuilt(new Request(url));

  const source = yield* responseText(response);

  const imports = yield* Effect.forEach(
    Array.fromIterable(String.matchAll(RELATIVE_MODULE_IMPORT)(source)),
    (match) => {
      return Effect.map(Effect.fromResult(Url.fromString(match.groups?.specifier ?? '', url)), (resolved) => {
        return resolved.href;
      });
    },
    {
      concurrency: 1,
    },
  );

  const module: BrowserModule = {
    contentType: response.headers.get('content-type'),
    status: response.status,
    url,
  };

  return {
    imports,
    module,
  };
});

/**
 * Follows relative browser module imports depth first from the pending URLs, recording each response once.
 */
const crawlFrom = Effect.fnUntraced(function* (pending: readonly string[], visited: HashMap.HashMap<string, BrowserModule>): Effect.fn.Return<HashMap.HashMap<string, BrowserModule>, Cause.IllegalArgumentError, BuiltWorker> {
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

layer(Layer.provideMerge(builtWorkerLayer, NodeServices.layer), {
  timeout: WORKER_LOAD_TIMEOUT,
})('Worker deployment artifact', (it) => {
  describe('Deployment artifact', () => {
    it.effect('contains a valid hosting manifest', () => {
      return Effect.gen(function* () {
        const manifest = yield* readProjectFile('dist/.openai/hosting.json');

        const decoded = yield* Effect.result(decodeManifest(manifest));

        assertTrue(Result.isSuccess(decoded));
      });
    });

    it.effect('exports a Worker fetch handler as an ES module', () => {
      return Effect.gen(function* () {
        const source = yield* readProjectFile('dist/server/index.js');

        const namespace: unknown = yield* Effect.promise(() => {
          return import(`data:text/javascript;base64,${Base64.encode(source)}`);
        });

        const deployed = yield* Schema.decodeUnknownEffect(DeployedModule)(namespace);
        assert.isFunction(deployed.default?.fetch);
      });
    });
  });

  describe('Compiled Studio pages', () => {
    it.effect.each([
      {
        path: '/connect',
        script: /src="\/assets\/hydrate\.js\?v=/u,
      },
      {
        path: '/library',
        script: /src="\/assets\/boot\.js\?v=/u,
      },
    ])('renders the page and compiled asset links for $path', ({ path, script }) => {
      return Effect.gen(function* () {
        const response = yield* fetchPage(path);

        const html = yield* responseText(response);
        assert.strictEqual(response.status, 200);
        assert.match(html, /^<!DOCTYPE html>/iu);
        assert.match(html, STYLESHEET_LINK);
        assert.match(html, script);
        assert.notMatch(html, /__PAGE_(?:SCRIPT|STYLES)__/u);
      });
    });
  });

  describe('Compiled stylesheet', () => {
    it.effect('serves the stylesheet a page links as cacheable CSS with the design tokens', () => {
      return Effect.gen(function* () {
        const page = yield* fetchPage('/connect');
        const html = yield* responseText(page);

        const href = yield* Effect.fromOption(
          Option.flatMapNullishOr(String.match(STYLESHEET_LINK)(html), (match) => {
            return match.groups?.href;
          }),
        );

        const response = yield* fetchBuilt(new Request(ORIGIN + href));

        const stylesheet = yield* responseText(response);
        assert.strictEqual(response.status, 200);
        assert.match(response.headers.get('content-type') ?? '', /^text\/css/u);
        assert.include(response.headers.get('cache-control') ?? '', 'immutable');
        assert.include(stylesheet, '@layer tokens');
      });
    });
  });

  describe('Compiled browser modules', () => {
    it.effect.each([
      {
        name: 'Connection',
      },
      {
        name: 'Group',
      },
      {
        name: 'Groups',
      },
      {
        name: 'Library',
      },
      {
        name: 'Result',
      },
    ])('exports the hydrated $name component from the Studio script', ({ name }) => {
      return Effect.gen(function* () {
        const response = yield* fetchBuilt(new Request(`${ORIGIN}/assets/studio.js`));

        const source = yield* responseText(response);
        assert.match(source, new RegExp(`export\\{[^}]*\\b${name}\\b[^}]*\\}`, 'u'));
      });
    });

    it.effect('serves every compiled browser module dependency', () => {
      return Effect.gen(function* () {
        const modules = yield* crawlBrowserModules;

        const urls = Array.map(modules, (module) => {
          return module.url;
        });

        assert.includeMembers(urls, ENTRY_MODULES);
        assert.deepStrictEqual(Array.filter(modules, isUnavailable), []);
      });
    });
  });
});
