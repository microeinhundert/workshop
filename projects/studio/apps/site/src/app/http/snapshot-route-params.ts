import { Effect, Result, Schema } from 'effect';

import { decodeQuery } from '#src/app/http/search-params.ts';
import type { PageRequest, RouteParams } from '#src/app/http/user-action.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { SnapshotFileRoute } from '#src/shared/model/routes/snapshot-file-route.ts';
import type { SnapshotDownloadRequest } from '#src/shared/model/snapshot-download-request.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * The failure for route parameters that address no snapshot.
 */
const invalidSnapshot = () => {
  return ValidationError.make({
    message: 'Invalid snapshot address',
  });
};

/**
 * Decodes the captured route parameters with the schema of the snapshot file route's own parameters.
 */
const decodeSnapshotParams = Schema.decodeUnknownResult(Schema.Struct(SnapshotFileRoute.routes.Original.params));

/**
 * Decodes the licence mode and the variant a snapshot file URL's query names, each at its default when the query leaves
 * it out.
 */
const downloadQuery = decodeQuery(Schema.Struct(SnapshotFileRoute.routes.Original.search), 'Use the commercial or noncommercial licence mode and the original or preview variant');

/**
 * The snapshot download a request asks for: the snapshot its route names, the licence mode and the variant its query
 * names.
 */
export const snapshotRequestFrom = Effect.fnUntraced(function* (page: PageRequest, params: RouteParams) {
  const { id } = yield* domain(() => {
    return Result.mapError(decodeSnapshotParams(params), invalidSnapshot);
  });

  const search = yield* downloadQuery(page.url);

  const request: SnapshotDownloadRequest = {
    ...search,
    id,
  };

  return request;
});
