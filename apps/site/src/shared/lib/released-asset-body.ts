import { Effect, Match } from 'effect';

import { cancelStream } from '#src/shared/lib/cancelled-stream.ts';
import type { StoredAsset } from '#src/shared/model/stored-asset.ts';

/**
 * Lets go of the open body of a stored asset the caller no longer reads, so storage stops sending it: a body held in
 * memory has nothing to release, and a stream that was read to its end or is being read already ignores the cancel.
 */
export const releasedAssetBody = ({ body }: StoredAsset) => {
  return Match.value(body).pipe(
    Match.when(Match.instanceOf(ReadableStream), cancelStream),
    Match.orElse(() => {
      return Effect.void;
    }),
  );
};
