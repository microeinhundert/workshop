import { loader } from '#src/app/http/llms-full.ts';

/**
 * The loader of the `llms-full.txt` route under a name of its own, since every route module exports
 * `loader` and the `testing` entry cannot hand them all out by that name.
 */
export const llmsFullLoader = (): Promise<Response> => {
  return loader();
};
