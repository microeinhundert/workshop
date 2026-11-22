import { Array, Cause, ConfigProvider, Context, Effect, Layer, ManagedRuntime } from 'effect';
import { Aead, SecureRandom } from 'effect/crypto';
import { HttpRouter } from 'effect/http';
import { assetVersion, browserBoot, browserFiles, browserScript, stylesheet } from 'studio:assets';

import { applicationLayer } from '#src/app/application-layer.ts';
import type { EffectBoundary } from '#src/app/http/effect-boundary.ts';
import { serveStudio } from '#src/app/http/studio-router.ts';
import { UserData } from '#src/app/lib/user-data.ts';
import { mcpRoutes } from '#src/app/mcp/mcp-server.ts';
import { R2RecordCopier } from '#src/app/r2-copy/api/r2-record-copier.ts';
import { R2RecordDeleter } from '#src/app/r2-copy/api/r2-record-deleter.ts';
import { R2Copies } from '#src/app/r2-copy/model/r2-copy.ts';
import { requestBoundary } from '#src/app/request-boundary.ts';
import { Databases } from '#src/app/request-database.ts';
import { rpcRoutes } from '#src/app/rpc/rpc-server.ts';
import { type SchemaGate, schemaGate } from '#src/app/schema-gate.ts';
import { storedUserData } from '#src/app/stored-user-data.ts';
import { Viewer } from '#src/app/views/viewer.ts';
import type { Environment } from '#src/app/worker-environment.ts';
import type { VaultCrypto } from '#src/features/connections/api/encrypted-credential-vault.ts';
import { SchemaMigrations } from '#src/shared/model/schema-migrations.ts';

/**
 * The crypto services the credential vaults of every request seal keys with.
 */
const VAULT_CRYPTO = Effect.gen(function* () {
  const aead = yield* Aead.Aead;
  const random = yield* SecureRandom.SecureRandom;

  return {
    aead,
    random,
  };
});

/**
 * Closes a web handler; a disposal that rejects is a defect of the application.
 */
const disposing = (dispose: () => Promise<void>) => {
  return Effect.tryPromise({
    catch: Cause.die,
    try: dispose,
  }).pipe(Effect.catch(Effect.failCause));
};

/**
 * The browser bundle every page of the Studio loads.
 */
const BROWSER_ASSETS = {
  boot: browserBoot,
  files: browserFiles,
  script: browserScript,
  stylesheet,
  version: assetVersion,
};

/**
 * The services one request brings to the application handlers: its user data opener, its schema migrations, its R2
 * copy and, as a reference with a default, its configuration provider.
 */
type RequestContext = Context.Context<R2Copies | SchemaMigrations | UserData>;

/**
 * What serving one request needs from the application built once per isolate: the Effect boundary for the request's
 * services, the vault crypto, the database opener, the schema gate, and the MCP and RPC handlers sharing the
 * application runtime.
 */
interface SharedApplication {
  readonly boundary: (requestContext: RequestContext) => EffectBoundary;
  readonly crypto: VaultCrypto;
  readonly databases: Databases['Service'];
  readonly gate: SchemaGate;
  readonly mcp: (request: Request, requestContext: RequestContext) => Promise<Response>;
  readonly rpc: (request: Request, requestContext: Context.Context<R2Copies | SchemaMigrations | UserData | Viewer>) => Promise<Response>;
}

/**
 * The schema migrations of a request's database, opened only when an operator endpoint asks for them.
 */
const requestMigrations = (databases: Databases['Service'], environment: Environment) => {
  const migrator = Effect.map(databases.open(environment), (database) => {
    return database.migrator;
  });

  return SchemaMigrations.of({
    migrate: Effect.flatMap(migrator, (opened) => {
      return opened.migrate;
    }),
    status: Effect.flatMap(migrator, (opened) => {
      return opened.status;
    }),
  });
};

/**
 * The copy of the R2 records of a request's bindings, opened only when its operator endpoint asks for it, once the
 * schema gate admits the database: the copy writes its progress to the table of the latest migration. The deletion of
 * the R2 records works on the request's bucket alone.
 */
const requestR2Copies = (application: SharedApplication, environment: Environment) => {
  return R2Copies.of({
    copyPage: Effect.gen(function* () {
      const database = yield* application.databases.open(environment);
      yield* application.gate(database.migrator);

      return yield* new R2RecordCopier(environment.BUCKET, database).copyPage;
    }),
    deletePage: new R2RecordDeleter(environment.BUCKET).deletePage,
  });
};

/**
 * The request context of one request: its users' data, schema migrations and R2 copy on the request's bindings, and
 * the configuration provider every `Config` of the request reads.
 */
const requestContextOf = (application: SharedApplication, environment: Environment): RequestContext => {
  const userData = storedUserData({
    crypto: application.crypto,
    databases: application.databases,
    environment,
    gate: application.gate,
  });

  return Context.make(UserData, userData).pipe(
    Context.add(SchemaMigrations, requestMigrations(application.databases, environment)),
    Context.add(R2Copies, requestR2Copies(application, environment)),
    Context.add(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(environment)),
  );
};

/**
 * Builds the Worker's fetch handler, which serves one request with its Worker bindings as request context: its
 * storage and the configuration provider every `Config` of the request reads.
 */
const serveRequests = (application: SharedApplication) => {
  return (request: Request, environment: Environment) => {
    const requestContext = requestContextOf(application, environment);

    return serveStudio(
      {
        assets: BROWSER_ASSETS,
        boundary: application.boundary(requestContext),
        mcp: (incoming) => {
          return application.mcp(incoming, requestContext);
        },
        rpc: (incoming, viewer) => {
          return application.rpc(incoming, Context.add(requestContext, Viewer, viewer));
        },
      },
      request,
    );
  };
};

/**
 * Closes the web handlers concurrently, then the runtime they share.
 */
const disposeAll = (disposers: readonly (() => Promise<void>)[], runtime: Effect.Effect<void>) => {
  const closings = Array.map(disposers, (dispose) => {
    return disposing(dispose);
  });

  return Effect.all(closings, {
    concurrency: 'unbounded',
    discard: true,
  }).pipe(Effect.andThen(runtime));
};

/**
 * Builds the application runtime once and returns the Worker's fetch handler. The Remix router serves every
 * request; its actions run Effect programs on the runtime and delegate the MCP endpoint and the pages' RPCs to Effect HTTP
 * handlers sharing its memo map. All receive the request's bindings as request context: its storage and the
 * configuration provider every `Config` of the request reads. Tests pass `replacements` for the services they control
 * and release the application with `dispose`, which closes the handlers and then the runtime they share.
 */
export const createApplication = (replacements?: Layer.Layer<never>) => {
  const memoMap = Layer.makeMemoMapUnsafe();
  const live = applicationLayer(replacements);

  const runtime = ManagedRuntime.make(live, {
    memoMap,
  });

  // Builds the application synchronously before the MCP and RPC handlers share it through the memo map.
  const crypto = runtime.runSync(VAULT_CRYPTO);
  const databases = runtime.runSync(Databases);

  const handlerOptions = {
    disableLogger: true,
    memoMap,
  };

  const mcp = HttpRouter.toWebHandler(mcpRoutes.pipe(Layer.provideMerge(live)), handlerOptions);
  const rpc = HttpRouter.toWebHandler(rpcRoutes.pipe(Layer.provideMerge(live)), handlerOptions);

  const fetch = serveRequests({
    boundary: (requestContext) => {
      return requestBoundary(runtime, requestContext);
    },
    crypto,
    databases,
    gate: schemaGate(),
    mcp: mcp.handler,
    rpc: rpc.handler,
  });

  return {
    dispose: disposeAll([mcp.dispose, rpc.dispose], runtime.disposeEffect),
    fetch,
  };
};

/**
 * The Cloudflare Worker entry point; one application runtime serves every request of the isolate.
 */
const worker = {
  fetch: createApplication().fetch,
};

export default worker;
