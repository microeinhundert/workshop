import { Function, Record } from 'effect';
import type { ServerBuild } from 'react-router';

/**
 * A route of a server build.
 */
type ServerRoute = NonNullable<ServerBuild['routes'][string]>;

/**
 * What a route of the Launcher without a page exports.
 */
type RouteModule = Pick<ServerRoute['module'], 'action' | 'loader'>;

/**
 * What a build holds beside its routes, which no route without a page reads.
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
export const buildOf = (modules: { readonly [Path in string]: RouteModule }): ServerBuild => {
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
