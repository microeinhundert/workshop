import { Cause, Effect } from 'effect';

import { DOCS_LLMS } from '#src/shared/lib/docs-llms.ts';

/**
 * `llms-full.txt`: every docs page as Markdown in one file for coding agents, prerendered to a static file. Rendering
 * only loads the compiled pages; a rejection would be a defect of the build, reported as one.
 */
export const loader = (): Promise<Response> => {
  return Effect.tryPromise({
    catch: Cause.die,
    try: () => {
      return DOCS_LLMS.full();
    },
  }).pipe(
    Effect.catch(Effect.failCause),
    Effect.map((text) => {
      return new Response(text, {
        headers: {
          'content-type': 'text/plain; charset=utf-8',
        },
      });
    }),
    Effect.runPromise,
  );
};
