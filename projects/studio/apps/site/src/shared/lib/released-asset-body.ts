import { Effect, Match } from 'effect';

import { cancelStream } from '#src/shared/lib/cancelled-stream.ts';
import type { StoredAsset } from '#src/shared/model/stored-asset.ts';

/**
 * Lets go of the open body of a stored asset the caller no longer reads, so storage stops sending it: a body held in
 * memory has nothing to release, and a stream that was read to its end or is being read already ignores the cancel.
 * The release never waits for storage to settle the cancel.
 */
export const releasedAssetBody = ({ body }: StoredAsset) => {
  return Match.value(body).pipe(
    Match.when(Match.instanceOf(ReadableStream), cancelStream),
    Match.orElse(() => {
      return Effect.void;
    }),
  );
};

/**
 * Uses the stored asset a render or a fetch opens and releases its body (`releasedAssetBody`) however the use ends.
 * Both the render and the use stay interruptible, so an abandoned request stops reading and frees what it holds, the
 * codec permit for one. Only the hand-off between them is masked: once the render has returned an asset, the use
 * starts and the release runs on every exit, success, failure or interruption. An interruption while the render itself
 * is pending, a storage get in flight, opens no asset to release, so a body that get was about to hand over is left to
 * the end of the request.
 */
export const withReleasedAsset = <Failure, Requirements, Used, UseFailure, UseRequirements>(render: Effect.Effect<StoredAsset, Failure, Requirements>, use: (asset: StoredAsset) => Effect.Effect<Used, UseFailure, UseRequirements>) => {
  return Effect.uninterruptibleMask((restore) => {
    return Effect.flatMap(restore(render), (asset) => {
      return restore(use(asset)).pipe(Effect.ensuring(releasedAssetBody(asset)));
    });
  });
};
