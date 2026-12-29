import { llmsIndex } from '#src/shared/lib/docs-llms.ts';

/**
 * `llms.txt`: the index of every docs page for coding agents, each linking its Markdown, prerendered to a static file.
 */
export const loader = (): Response => {
  return new Response(llmsIndex(), {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
    },
  });
};
