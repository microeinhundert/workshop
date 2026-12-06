import type { Route } from '@effect/ui';
import { Array, type Effect, pipe, Record, String } from 'effect';
import { FindMyWay, HttpRouter, type HttpServerResponse } from 'effect/http';

import { AdminRoute } from '#src/shared/model/routes/admin-route.ts';
import { AssetRoute } from '#src/shared/model/routes/asset-route.ts';
import { DataRoute } from '#src/shared/model/routes/data-route.ts';
import { FileRoute } from '#src/shared/model/routes/file-route.ts';
import { FormRoute } from '#src/shared/model/routes/form-route.ts';
import { PlatformRoute } from '#src/shared/model/routes/platform-route.ts';
import { SnapshotFileRoute } from '#src/shared/model/routes/snapshot-file-route.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * The longest URL the platform hands over: a path variable is never cut short by the router's own limit.
 */
const MAX_URL_LENGTH = 16_384;

/**
 * How the router matches a path: exactly as the Studio's routes name it, with case, trailing slashes and repeated
 * slashes meaning something, and every variable a whole segment.
 */
export const ROUTER_CONFIG = {
  ...FindMyWay.strictConfig,
  maxParamLength: MAX_URL_LENGTH,
};

/**
 * The HTTP methods the Studio's own routes use; `GET` routes also answer `HEAD`.
 */
export type RouteMethod = 'GET' | 'POST';

/**
 * An absolute path a router registers a route under.
 */
export type RoutePath = `/${string}`;

/**
 * One route of the Studio as the router serves it: the route template, its method and the paths it is registered under.
 * A `Route` has no method, so the method is kept beside it here.
 */
export interface StudioEndpoint {
  readonly method: RouteMethod;
  readonly paths: readonly RoutePath[];
  readonly route: Route.Any;
  readonly writes: boolean;
}

/**
 * Whether a template is an absolute path, as every route of the Studio is.
 */
const isRoutePath = (path: string): path is RoutePath => {
  return pipe(path, String.startsWith('/'));
};

/**
 * Options of an endpoint.
 */
interface EndpointOptions {
  /**
   * Whether it is also registered with a trailing slash, which the strict router does not match otherwise.
   */
  readonly trailingSlash?: boolean;
  /**
   * Whether the whole route is a write, which a client disconnect never cuts short.
   */
  readonly writes?: boolean;
}

/**
 * The paths the router registers a template under. A template is a router path as it stands: `:name` is a variable, and
 * a final `*` is the wildcard, which the router names `*` as well.
 */
const routerPaths = (route: Route.Any, options: EndpointOptions | undefined): readonly RoutePath[] => {
  if (options?.trailingSlash === true && route.path !== '/') {
    return Array.filter([route.path, String.concat(route.path, '/')], isRoutePath);
  }

  return Array.filter([route.path], isRoutePath);
};

/**
 * An endpoint of the given method and route.
 */
const endpoint = (method: RouteMethod, route: Route.Any, options?: EndpointOptions): StudioEndpoint => {
  return {
    method,
    paths: routerPaths(route, options),
    route,
    writes: options?.writes === true,
  };
};

/**
 * The options of a page: its trailing-slash twin is registered too, so the page answers it with the permanent redirect
 * to its URL without the slash (`routeAnswer`), as Effect UI's routes normalise it. The root has no twin.
 */
const PAGE_OPTIONS = {
  trailingSlash: true,
};

/**
 * The options of a route that is one write: a client disconnect never interrupts it, so its write finishes.
 */
const WRITE_OPTIONS = {
  writes: true,
};

/**
 * Every route of the Studio with its method, grouped by the controller that owns it: browser scripts and the stylesheet,
 * the operator's schema migrations, the pages' data calls, result files and the reference images they were generated
 * from, the snapshot files and their attribution manifests, native form actions, pages and the platform endpoints. The routes are the templates of the route unions, which
 * links, forms, redirects and the RPC client print from.
 */
export const studioEndpoints = {
  admin: {
    migrate: endpoint('POST', AdminRoute.routes.Migrate, WRITE_OPTIONS),
    migrations: endpoint('GET', AdminRoute.routes.Migrations),
  },
  assets: {
    file: endpoint('GET', AssetRoute.routes.File),
    hydrate: endpoint('GET', AssetRoute.routes.Hydrate),
  },
  data: {
    // The RPC client's HTTP protocol posts to its URL with a trailing slash.
    rpc: endpoint('POST', DataRoute.routes.Rpc, {
      trailingSlash: true,
    }),
  },
  files: {
    download: endpoint('GET', FileRoute.routes.Download),
    image: endpoint('GET', FileRoute.routes.Image),
    referenceDownload: endpoint('GET', FileRoute.routes.ReferenceDownload),
    referenceImage: endpoint('GET', FileRoute.routes.ReferenceImage),
  },
  forms: {
    connect: endpoint('POST', FormRoute.routes.Connect),
    // A reload of the connection page the server answered a rejected key with, at the form's action.
    connectReload: endpoint('GET', StudioRoute.routes.ConnectionAnswer),
    disconnect: endpoint('POST', FormRoute.routes.Disconnect),
  },
  pages: {
    connection: endpoint('GET', StudioRoute.routes.Connection, PAGE_OPTIONS),
    group: endpoint('GET', StudioRoute.routes.Group, PAGE_OPTIONS),
    groups: endpoint('GET', StudioRoute.routes.Groups, PAGE_OPTIONS),
    home: endpoint('GET', StudioRoute.routes.Home, PAGE_OPTIONS),
    library: endpoint('GET', StudioRoute.routes.Library, PAGE_OPTIONS),
    result: endpoint('GET', StudioRoute.routes.Result, PAGE_OPTIONS),
    snapshotCollection: endpoint('GET', StudioRoute.routes.SnapshotCollection, PAGE_OPTIONS),
    snapshotCollections: endpoint('GET', StudioRoute.routes.SnapshotCollections, PAGE_OPTIONS),
    snapshotFavorites: endpoint('GET', StudioRoute.routes.SnapshotFavorites, PAGE_OPTIONS),
    snapshots: endpoint('GET', StudioRoute.routes.Snapshots, PAGE_OPTIONS),
  },
  platform: {
    mcp: endpoint('POST', PlatformRoute.routes.Mcp),
  },
  snapshots: {
    attribution: endpoint('GET', SnapshotFileRoute.routes.Attribution),
    original: endpoint('GET', SnapshotFileRoute.routes.Original),
  },
};

/**
 * Every route of the Studio, as the router registers them.
 */
export const STUDIO_ROUTES = Array.flatMap(Record.values(studioEndpoints), (group): readonly StudioEndpoint[] => {
  const routes: {
    readonly [key: string]: StudioEndpoint;
  } = group;

  return Record.values(routes);
});

/**
 * Registers a route's handler on the router, under each path the route is registered with, answering the route's method
 * (`GET` routes answer `HEAD` as well). A route that writes runs uninterruptibly: a client disconnect interrupts every
 * other route's fiber, but never leaves a write half done.
 */
export const studioRoute = <Failure, Requirements>(route: StudioEndpoint, handler: Effect.Effect<HttpServerResponse.HttpServerResponse, Failure, Requirements>) => {
  const routes = Array.map(route.paths, (path) => {
    return HttpRouter.route(route.method, path, handler, {
      uninterruptible: route.writes,
    });
  });

  return HttpRouter.addAll(routes);
};
