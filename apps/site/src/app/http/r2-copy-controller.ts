import { Effect, Schema } from 'effect';
import { HttpServerResponse } from 'effect/http';
import { createController } from 'remix/router';

import { type EffectBoundary, runOperatorProgram } from '#src/app/http/effect-boundary.ts';
import { UNCACHED_RESPONSE_OPTIONS } from '#src/app/http/error-responses.ts';
import { requireOperator } from '#src/app/http/operator-guard.ts';
import { decodeQuery } from '#src/app/http/search-params.ts';
import { R2CopyProgressSchema } from '#src/app/r2-copy/model/r2-copy-progress.ts';
import { R2Copies } from '#src/app/r2-copy/model/r2-copy.ts';
import { R2DeletionPageSchema, R2DeletionQuerySchema } from '#src/app/r2-copy/model/r2-record-deletion.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

/**
 * Encodes the copy progress as the JSON body of an operator response.
 */
const encodeProgress = Schema.encodeEffect(R2CopyProgressSchema);

/**
 * Encodes a deletion page as the JSON body of an operator response.
 */
const encodeDeletionPage = Schema.encodeEffect(R2DeletionPageSchema);

/**
 * Decodes the mode and cursor of a deletion request from its query.
 */
const decodeDeletionQuery = decodeQuery(R2DeletionQuerySchema, 'The deletion needs ?mode=dry-run or ?mode=delete and an optional cursor');

/**
 * Lists the next page of the bucket within this one request, deletes its R2 JSON record keys when the query asks to
 * delete, and answers the page as uncached JSON.
 */
const deletePage = Effect.fnUntraced(function* (request: Request, url: URL) {
  yield* requireOperator(request);
  const query = yield* decodeDeletionQuery(url);
  const copies = yield* R2Copies;

  const page = yield* copies.deletePage(query);

  const body = yield* encodeDeletionPage(page).pipe(Effect.orDie);

  return HttpServerResponse.toWeb(HttpServerResponse.jsonUnsafe(body, UNCACHED_RESPONSE_OPTIONS));
});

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
 * The operator endpoints of the one-time copy of the R2 JSON records into the database, guarded like the migration
 * endpoints by the migration token, which they never log: `POST /admin/copy-r2`, which `studio-db copy-r2` calls until
 * the progress it answers is done, and `POST /admin/delete-r2-records?mode=dry-run|delete`, which `studio-db
 * delete-r2-records` calls page by page to list, and then delete, the copied records.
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
      deleteRecords: ({ request, url }) => {
        return runOperatorProgram(
          boundary,
          {
            request,
            route: 'admin/delete-r2-records',
          },
          deletePage(request, url),
        );
      },
    },
  });
};
