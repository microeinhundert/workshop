import { Context, Effect, Function, Layer, Record, type Scope } from 'effect';
import type { ServerBuild } from 'react-router';

import { effectRoutes } from '#src/shared/lib/effect-routes.ts';

/**
 * The words of a greeting.
 */
type GreetingText = string;

/**
 * A service the routes of these tests read, so that a handler shows it runs with the program's services.
 */
export class Greeting extends Context.Service<Greeting, GreetingText>()('@microeinhundert/effect-router/tests/helpers/served-routes/Greeting') {}

/**
 * The greeting the tests' program provides.
 */
export const greetingLayer = Layer.succeed(Greeting, 'Good evening');

/**
 * The routes of a program whose one service is {@link Greeting}.
 */
export const routes = effectRoutes<Greeting>();

/**
 * A route of a server build.
 */
type ServerRoute = NonNullable<ServerBuild['routes'][string]>;

/**
 * What a route of a build exports, without a component: React Router answers with the handler's own value.
 */
type RouteModule = Omit<ServerRoute['module'], 'default'>;

/**
 * What a build holds beside its routes, which no route without a component reads.
 */
const EMPTY_BUILD: Omit<ServerBuild, 'routes'> = {
  assets: {
    entry: {
      imports: [],
      module: '',
    },
    routes: {},
    url: '',
    version: 'test',
  },
  assetsBuildDirectory: '',
  entry: {
    module: {
      default: () => {
        return new Response();
      },
    },
  },
  future: {},
  isSpaMode: false,
  prerender: [],
  publicPath: '/',
  routeDiscovery: {
    manifestPath: '/__manifest',
    mode: 'initial',
  },
  ssr: true,
};

/**
 * A server build that holds the given routes by their paths, as React Router's compiler writes one.
 */
const buildOf = (modules: { readonly [Path in string]: RouteModule }): ServerBuild => {
  return {
    ...EMPTY_BUILD,
    routes: Record.map(modules, (module, path) => {
      return {
        id: path,
        // React Router reads a route without a component as one that answers with its handler's own value, but its type
        // of a compiled module, which its own compiler writes, names the component as always there.
        module: Function.cast<RouteModule, ServerRoute['module']>(module),
        path,
      };
    }),
  };
};

/**
 * Serves the given routes, by their paths, in the scope of the test: asks one address of them.
 */
export const served = Effect.fnUntraced(function* (modules: { readonly [Path in string]: RouteModule }): Effect.fn.Return<(path: string, init?: RequestInit) => Effect.Effect<Response>, never, Greeting | Scope.Scope> {
  const answer = yield* routes.requestHandler(buildOf(modules));

  return (path, init) => {
    return Effect.promise(() => {
      return answer(new Request(`http://routes.test/${path}`, init));
    });
  };
});
