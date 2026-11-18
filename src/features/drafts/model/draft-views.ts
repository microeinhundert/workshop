import { Schema } from 'effect';

import { Composition } from '@/features/drafts/model/composition';
import { ImageReferenceSchema } from '@/shared/model/schemas';

/**
 * One attached image of a draft with the tag and number the prompt refers to it by.
 */
const ReferenceMapEntrySchema = Schema.Struct({
  id: Schema.String,
  image_number: Schema.Int,
  key: Schema.String,
  purpose: Schema.String,
  role: Schema.String,
  tag: Schema.String,
});

/**
 * Fields of a draft as the draft tools answer it: its stored fields plus its reference map.
 */
const DRAFT_FIELDS = { ...Composition.fields, reference_map: Schema.Array(ReferenceMapEntrySchema) };

/**
 * A saved draft with its reference map.
 */
export const DraftViewSchema = Schema.Struct(DRAFT_FIELDS);

/**
 * A reference image of a read draft together with its bytes, which travel as base64.
 */
const DraftImageSchema = Schema.Struct({ ...ImageReferenceSchema.fields, data: Schema.Uint8ArrayFromBase64, mime: Schema.String });

/**
 * A read draft with every reference image and its bytes, keyed by slot.
 */
export const DraftReadSchema = Schema.Struct({ ...DRAFT_FIELDS, images: Schema.Record(Schema.String, DraftImageSchema) });

/**
 * A read draft as the model sees it in text: the reference images without their bytes, which travel as image
 * content instead.
 */
export const DraftReadSummarySchema = Schema.Struct({ ...DRAFT_FIELDS, images: Schema.Record(Schema.String, ImageReferenceSchema) });

/**
 * Compact listing entry of a draft.
 */
const DraftSummarySchema = Schema.Struct({
  hasPerson: Schema.Boolean,
  hasScene: Schema.Boolean,
  id: Schema.String,
  updated: Schema.DateTimeUtcFromString,
});

/**
 * The Studio overview: whether BFL is connected, the recent drafts, the draft asked about and the private
 * pages for the gallery and the connection.
 */
export const StudioOverviewSchema = Schema.Struct({
  connected: Schema.Boolean,
  draft_id: Schema.NullOr(Schema.String),
  drafts: Schema.Array(DraftSummarySchema),
  gallery_url: Schema.String,
  setup_url: Schema.String,
});
