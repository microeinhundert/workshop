import type { SnapshotDownloadTarget } from '@microeinhundert/studio-image-search/shared/model/snapshot-download-target.ts';
import { Effect, Function, Option, Result } from 'effect';

import { fileTooLarge } from '#src/features/snapshots/api/snapshot-file-refusals.ts';
import type { SnapshotBytes, SnapshotFilesPort } from '#src/features/snapshots/model/snapshot-files.ts';
import { readBounded } from '#src/shared/api/byte-stream.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * Fails with the refusal of a file over the cap as soon as the running size passes it.
 */
const requireWithin = (maxBytes: number) => {
  return (size: number): Result.Result<void, StudioFailure> => {
    if (size > maxBytes) {
      return Result.fail(fileTooLarge());
    }

    return Result.void;
  };
};

/**
 * Reads the file of a target into memory through the source's download, within the scope of that download: a declared
 * size over `maxBytes` is refused before a byte is pulled, and the transfer is cancelled as soon as more than
 * `maxBytes` have streamed, whatever size the provider declared or left out.
 */
export const readSnapshotFile = (files: Pick<SnapshotFilesPort, 'download'>, target: SnapshotDownloadTarget, maxBytes: number) => {
  return Effect.scoped(
    Effect.gen(function* () {
      const file = yield* files.download(target);
      const requireSize = requireWithin(maxBytes);

      yield* domain(() => {
        return requireSize(Option.getOrElse(file.size, Function.constant(0)));
      });

      const data = yield* readBounded(file.body, requireSize, Function.identity);

      const bytes: SnapshotBytes = {
        data,
        mediaType: file.mediaType,
      };

      return bytes;
    }),
  );
};
