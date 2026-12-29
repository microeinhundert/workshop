import { loader } from '#src/app/http/llms-index.ts';

/**
 * The loader of the `llms.txt` route under a name of its own, since every route module exports
 * `loader` and the `testing` entry cannot hand them all out by that name.
 */
export const llmsIndexLoader = (): Promise<Response> => {
  return loader();
};
