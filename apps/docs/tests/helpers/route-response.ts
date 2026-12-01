import { Duration, Effect } from 'effect';

/**
 * How long a route that renders every page as Markdown may take: it compiles every page, as the search index does.
 */
export const RENDER_TIMEOUT = Duration.toMillis(Duration.seconds(30));

/**
 * The status, content type and text of what a resource route's loader answers.
 */
export const routeResponse = Effect.fn('routeResponse')(function* (respond: () => Promise<Response>) {
  const response = yield* Effect.promise(respond);

  const text = yield* Effect.promise(() => {
    return response.text();
  });

  return {
    status: response.status,
    text,
    type: response.headers.get('content-type') ?? '',
  };
});
