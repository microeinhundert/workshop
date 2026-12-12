import { loader } from '#src/app/http/page-markdown.ts';

/**
 * The loader of the route of a page's Markdown under a name of its own, since every route module exports
 * `loader` and the `testing` entry cannot hand them all out by that name.
 */
export const pageMarkdownLoader = (args: Parameters<typeof loader>[0]): Promise<Response> => {
  return loader(args);
};
