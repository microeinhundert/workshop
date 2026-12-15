import type { ExecutionContext } from '@cloudflare/workers-types';
import { Cause, ConfigProvider, Context, Deferred, Duration, Effect, Function, Layer, ManagedRuntime, Option } from 'effect';
import { Aead, SecureRandom } from 'effect/crypto';
import { HttpRouter } from 'effect/http';
import { assetVersion, browserFiles, browserHydrate, stylesheet, widgetScript, widgetStylesheet } from 'studio:assets';

import { applicationLayer } from '#src/app/application-layer.ts';
import { BrowserAssets } from '#src/app/http/frontend-assets.ts';
import { RequestEnd } from '#src/app/http/request-end.ts';
import { ROUTER_CONFIG } from '#src/app/http/studio-route.ts';
import { studioRouter } from '#src/app/http/studio-router.ts';
import { UserData } from '#src/app/lib/user-data.ts';
import { Databases } from '#src/app/request-database.ts';
import { SchemaGate } from '#src/app/schema-gate.ts';
import { storedUserData } from '#src/app/stored-user-data.ts';
import type { Environment } from '#src/app/worker-environment.ts';
import type { VaultCrypto } from '#src/features/connections/api/encrypted-credential-vault.ts';
import { SchemaMigrations } from '#src/shared/model/schema-migrations.ts';

/**
 * The crypto services the credential vaults of every request seal keys with.
 */
const VAULT_CRYPTO = Effect.gen(function* () {
  const aead = yield* Aead.Aead;
  const secureRandom = yield* SecureRandom.SecureRandom;

  return {
    aead,
    random: secureRandom,
  };
});

/**
 * Closes the web handler; a disposal that rejects is a defect of the application.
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
  files: browserFiles,
  hydrate: browserHydrate,
  stylesheet,
  version: assetVersion,
  widget: {
    script: widgetScript,
    stylesheet: widgetStylesheet,
  },
};

/**
 * The services one request brings to the application handlers: its user data opener, its schema migrations and, as a
 * reference with a default, its configuration provider.
 */
type RequestContext = Context.Context<SchemaMigrations | UserData>;

/**
 * How a request reports its end to the host. Nothing waits on the request's deferred until the response exists.
 */
interface RequestEnding {
  /**
   * Runs once the request's scope has closed, which settles what `whenEnded` answers.
   */
  readonly end: Effect.Effect<void>;
  /**
   * Answers once `end` has run.
   */
  readonly whenEnded: () => Promise<void>;
}

/**
 * What serving one request needs from the application built once per isolate: the vault crypto, the database opener,
 * the schema gate and the Studio's web handler, which shares the application runtime.
 */
interface SharedApplication {
  readonly crypto: VaultCrypto;
  readonly databases: Databases['Service'];
  readonly gate: SchemaGate['Service'];
  readonly handle: (request: Request, requestContext: RequestContext) => Promise<Response>;
  readonly requestEnds: () => RequestEnding;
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
 * The request context of one request: its users' data and schema migrations on the request's bindings, and
 * the configuration provider every `Config` of the request reads.
 */
const requestContextOf = (application: SharedApplication, environment: Environment): RequestContext => {
  const userData = storedUserData({
    crypto: application.crypto,
    databases: application.databases,
    environment,
    gate: application.gate,
  });

  return Context.make(UserData, userData).pipe(Context.add(SchemaMigrations, requestMigrations(application.databases, environment)), Context.add(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(environment)));
};

/**
 * Builds the Worker's fetch handler, which serves one request with its Worker bindings as request context: its
 * storage and the configuration provider every `Config` of the request reads. It keeps the Worker alive with
 * `waitUntil` until the request has ended.
 */
const serveRequests = (application: SharedApplication) => {
  return (request: Request, environment: Environment, executionContext: Pick<ExecutionContext, 'waitUntil'>) => {
    const { end, whenEnded } = application.requestEnds();

    const response = application.handle(request, requestContextOf(application, environment).pipe(Context.add(RequestEnd, end)));

    // A client disconnect answers the request at once, but its fibers finish the writes that must not be cut short
    // afterwards; the host keeps the Worker alive until the request's scope has closed. A response that failed to
    // build started no request scope, so there is nothing to wait for.
    executionContext.waitUntil(response.then(whenEnded).catch(Function.constVoid));

    return response;
  };
};

/**
 * The longest the Worker waits for a request to end after it was answered. The host ends a `waitUntil` after 30
 * seconds anyway; the bound keeps a request whose scope never closes from holding its waiting fiber for as long as
 * the isolate lives.
 */
export const REQUEST_END_WAIT = Duration.seconds(30);

/**
 * Makes the endings of requests on the application runtime: a request ends once its scope has closed, and waiting
 * for it gives up after {@link REQUEST_END_WAIT}, which logs `request_end_wait_expired`.
 */
export const requestEndings = (runtime: ManagedRuntime.ManagedRuntime<never, never>) => {
  return (): RequestEnding => {
    const ended = runtime.runSync(Deferred.make<void>());

    return {
      end: Deferred.succeed(ended, undefined).pipe(Effect.asVoid),
      whenEnded: () => {
        return runtime.runPromise(
          Effect.gen(function* () {
            const outcome = yield* Deferred.await(ended).pipe(Effect.timeoutOption(REQUEST_END_WAIT));

            if (Option.isNone(outcome)) {
              yield* Effect.logWarning('request_end_wait_expired');
            }
          }),
        );
      },
    };
  };
};

/**
 * Builds the application runtime once and returns the Worker's fetch handler. One `effect/http` router serves every
 * request: its routes run Effect programs on the application's services, with the request's bindings as request context
 * (its storage and the configuration provider every `Config` of the request reads), and the MCP endpoint and the pages'
 * RPCs are routes of it. Tests pass `replacements` for the services they control and release the application with
 * `dispose`, which closes the router and then the runtime it shares.
 */
export const createApplication = (replacements?: Layer.Layer<never>) => {
  const memoMap = Layer.makeMemoMapUnsafe();
  const live = applicationLayer(replacements);

  const runtime = ManagedRuntime.make(live, {
    memoMap,
  });

  // Builds the application synchronously before the router shares it through the memo map.
  const crypto = runtime.runSync(VAULT_CRYPTO);
  const databases = runtime.runSync(Databases);
  const gate = runtime.runSync(SchemaGate);

  const studio = HttpRouter.toWebHandler(studioRouter.pipe(Layer.provideMerge(Layer.merge(live, Layer.succeed(BrowserAssets, BROWSER_ASSETS)))), {
    disableLogger: true,
    memoMap,
    routerConfig: ROUTER_CONFIG,
  });

  const fetch = serveRequests({
    crypto,
    databases,
    gate,
    handle: studio.handler,
    requestEnds: requestEndings(runtime),
  });

  return {
    dispose: Effect.andThen(disposing(studio.dispose), runtime.disposeEffect),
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
