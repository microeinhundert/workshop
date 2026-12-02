import { AuthenticityStatusSchema } from '@microeinhundert/studio-image-search/shared/model/authenticity.ts';
import { CaptureDateEvidence } from '@microeinhundert/studio-image-search/shared/model/capture-date.ts';
import { isLicenceAllowed, LicenceKindSchema, type LicenceMode } from '@microeinhundert/studio-image-search/shared/model/licence.ts';
import { SettingStatusSchema } from '@microeinhundert/studio-image-search/shared/model/setting.ts';
import { SnapshotIdSchema, SnapshotProviderNameSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { SnapshotLocationSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-location.ts';
import { originKeyOf } from '@microeinhundert/studio-image-search/shared/model/snapshot-origins.ts';
import { PixelSizeSchema, type Snapshot } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';
import { Schema, Struct } from 'effect';

/**
 * What a model needs of a snapshot to choose one: its id, title and provider, where it was taken and the evidence for
 * that, when it was taken and the evidence for that, its original's size, the class of its licence, whether it can be
 * taken as unprocessed (never a verified camera original), the page that describes it and its origin key: summaries that
 * share one are the same photograph, which two providers list under their own IDs. It holds no coordinate, no
 * serial number and no bytes.
 */
export const SnapshotSummarySchema = Schema.Struct({
  authenticity: AuthenticityStatusSchema,
  captureDate: CaptureDateEvidence,
  creator: Schema.optionalKey(Schema.String),
  id: SnapshotIdSchema,
  licence: Schema.Struct({
    kind: LicenceKindSchema,
    name: Schema.optionalKey(Schema.String),
  }),
  originKey: SnapshotIdSchema,
  place: SnapshotLocationSchema.mapFields(Struct.omit(['point'])),
  provider: SnapshotProviderNameSchema,
  setting: SettingStatusSchema,
  size: PixelSizeSchema,
  sourceUrl: Schema.String,
  title: Schema.String,
}).annotate({
  identifier: 'SnapshotSummary',
});

/**
 * What a model needs of a snapshot to choose one, as {@link SnapshotSummarySchema} decodes it.
 */
export type SnapshotSummary = typeof SnapshotSummarySchema.Type;

/**
 * The summary of a snapshot.
 */
export const snapshotSummary = (snapshot: Snapshot): SnapshotSummary => {
  return {
    ...Struct.pick(snapshot, ['captureDate', 'creator', 'id', 'provider', 'sourceUrl', 'title']),
    authenticity: snapshot.authenticity.status,
    licence: Struct.pick(snapshot.licence, ['kind', 'name']),
    originKey: originKeyOf(snapshot),
    place: Struct.omit(snapshot.location, ['point']),
    setting: snapshot.setting.status,
    size: Struct.pick(snapshot.original, ['height', 'width']),
  };
};

/**
 * Whether a model may be shown the snapshot under the licence mode: the licence mode allows its licence, so no-derivatives
 * and unknown licences never are.
 */
export const isShownUnder = (mode: LicenceMode, snapshot: Snapshot): boolean => {
  return isLicenceAllowed(snapshot.licence.kind, mode);
};
