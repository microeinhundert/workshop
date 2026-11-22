import { Effect, Schema } from 'effect';
import { HttpServerResponse } from 'effect/http';
import { createController } from 'remix/router';

import { type EffectBoundary, runOperatorProgram } from '#src/app/http/effect-boundary.ts';
import { UNCACHED_RESPONSE_OPTIONS } from '#src/app/http/error-responses.ts';
import { requireOperator } from '#src/app/http/operator-guard.ts';
import { R2CopyProgressSchema } from '#src/app/r2-copy/model/r2-copy-progress.ts';
import { R2Copies } from '#src/app/r2-copy/model/r2-copy.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

/**
 * Encodes the copy progress as the JSON body of an operator response.
 */
const encodeProgress = Schema.encodeEffect(R2CopyProgressSchema);

/**
 * Copies the next page of the R2 records within this one request and answers the progress as uncached JSON.
 */
const copyPage = Effect.fnUntraced(function* (request: Request) {
  yield* requireOperator(request);
  const copies = yield* R2Copies;

  const progress = yield* copies.copyPage;

  const body = yield* encodeProgress(progress).pipe(Effect.orDie);

  return HttpServerResponse.toWeb(HttpServerResponse.jsonUnsafe(body, UNCACHED_RESPONSE_OPTIONS));
});

/**
 * The operator endpoint of the one-time copy of the R2 JSON records into the database: `POST /admin/copy-r2`, guarded
 * like the migration endpoints by the migration token, which it never logs. `studio-db copy-r2` calls it until the
 * progress it answers is done.
 */
export const r2CopyController = (boundary: EffectBoundary) => {
  return createController(studioRoutes.r2Copy, {
    actions: {
      copy: ({ request }) => {
        return runOperatorProgram(
          boundary,
          {
            request,
            route: 'admin/copy-r2',
          },
          copyPage(request),
        );
      },
    },
  });
};
