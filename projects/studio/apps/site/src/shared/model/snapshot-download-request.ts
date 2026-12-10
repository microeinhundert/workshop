import { LicenceModeSchema } from '@microeinhundert/studio-image-search/shared/model/licence.ts';
import { SnapshotDownloadVariantSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-download-target.ts';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Effect, Schema } from 'effect';

/**
 * What a snapshot download is asked by: the snapshot, the use its rights are checked against (the finder's licence
 * mode, which the strictest, `commercial`, stands for when the address names none) and which file of it: the
 * `original`, or the smaller `preview` as an explicit choice.
 */
export const SnapshotDownloadRequestSchema = Schema.Struct({
  id: SnapshotIdSchema,
  licenceMode: LicenceModeSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed('commercial'))),
  variant: SnapshotDownloadVariantSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed('original'))),
});

/**
 * What a snapshot download is asked by, as {@link SnapshotDownloadRequestSchema} decodes it.
 */
export type SnapshotDownloadRequest = typeof SnapshotDownloadRequestSchema.Type;
