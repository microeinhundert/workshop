import { LicenceModeSchema } from '@microeinhundert/studio-image-search/shared/model/licence.ts';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Array, Predicate, Schema, Struct } from 'effect';

import { SnapshotPreviewSchema } from '#src/features/snapshots/model/snapshot-preview.ts';

/**
 * The most snapshots one card shows: a full page of `snapshot_search`.
 */
export const MAX_CARD_SNAPSHOTS = 12;

/**
 * The snapshots a card shows, one to {@link MAX_CARD_SNAPSHOTS}; more are refused.
 */
export const SnapshotCardIdsSchema = Schema.Struct({
  ids: Schema.Array(SnapshotIdSchema).check(
    Schema.isMinLength(1),
    Schema.isMaxLength(MAX_CARD_SNAPSHOTS, {
      message: `Show at most ${MAX_CARD_SNAPSHOTS} snapshots at a time`,
    }),
  ),
});

/**
 * What showing snapshots as a card takes: their ids and the licence mode their rights are checked against, which is the
 * person's saved one.
 */
export const SnapshotCardRequestSchema = Schema.Struct({
  ...SnapshotCardIdsSchema.fields,
  licenceMode: LicenceModeSchema,
});

/**
 * What showing snapshots as a card takes, as {@link SnapshotCardRequestSchema} decodes it.
 */
export type SnapshotCardRequest = typeof SnapshotCardRequestSchema.Type;

/**
 * A tile's picture as the card carries it: its encoded bytes as base64, and their image type, one a preview has.
 */
const SnapshotCardPictureSchema = Schema.Struct({
  data: Schema.String,
  mime: SnapshotPreviewSchema.fields.mime,
});

/**
 * One snapshot of the card: its snapshot ID, its title once its detail was read, and its picture, or the note that
 * says why it has none.
 */
export const SnapshotCardTileSchema = Schema.Struct({
  id: SnapshotIdSchema,
  note: Schema.optionalKey(Schema.String),
  picture: Schema.optionalKey(SnapshotCardPictureSchema),
  title: Schema.optionalKey(Schema.String),
});

/**
 * One snapshot of the card, as {@link SnapshotCardTileSchema} decodes it.
 */
export type SnapshotCardTile = typeof SnapshotCardTileSchema.Type;

/**
 * The snapshot card: the snapshots asked for, each once, in the order asked.
 */
export const SnapshotCardSchema = Schema.Struct({
  snapshots: Schema.Array(SnapshotCardTileSchema),
});

/**
 * The `_meta` of a tool result the snapshot card shows: the card, delivered to the widget alone.
 */
export const SnapshotCardMetaSchema = Schema.Struct({
  'studio/snapshotCard': SnapshotCardSchema,
});

/**
 * What the model is told of a card: each snapshot without its picture, and whether the person sees one.
 */
export const SnapshotCardSummarySchema = Schema.Struct({
  snapshots: Schema.Array(
    SnapshotCardTileSchema.mapFields(Struct.omit(['picture'])).mapFields(
      Struct.assign({
        shown: Schema.Boolean,
      }),
    ),
  ),
});

/**
 * The summary of a card for the model: its tiles without their pixels, each saying whether it shows a picture.
 */
export const snapshotCardSummary = (card: typeof SnapshotCardSchema.Type): typeof SnapshotCardSummarySchema.Type => {
  return {
    snapshots: Array.map(card.snapshots, (tile) => {
      return {
        ...Struct.omit(tile, ['picture']),
        shown: Predicate.isNotUndefined(tile.picture),
      };
    }),
  };
};
