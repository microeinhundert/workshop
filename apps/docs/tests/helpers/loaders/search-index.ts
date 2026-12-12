import { loader } from '#src/app/http/search-index.ts';

/**
 * The loader of the search index route under a name of its own, since every route module exports
 * `loader` and the `testing` entry cannot hand them all out by that name.
 */
export const searchIndexLoader = (): Promise<Response> => {
  return loader();
};
