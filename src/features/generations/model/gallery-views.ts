import { Schema } from 'effect';

import { BulkStatusSchema } from '@/features/generations/model/bulk-generation';
import { GenerationStatusSchema, LayoutRowSchema, ParentSchema, ResolutionSchema } from '@/shared/model/schemas';
import { BulkCountsSchema } from '@/shared/model/view-models';

/**
 * Fields every gallery and history card shows: when and how the generation was made, its status and prompt,
 * plus its preview image and page once available. Cards narrow these fields; their order is the order of the
 * hydrated page props.
 */
const CARD_FIELDS = {
  created: Schema.DateTimeUtcFromString,
  draft_id: Schema.String,
  image_url: Schema.optionalKey(Schema.String),
  prompt: Schema.String,
  request_id: Schema.String,
  resolution: ResolutionSchema,
  status: GenerationStatusSchema,
  view_url: Schema.optionalKey(Schema.String),
};

/**
 * Gallery card of a bulk generation, with its member counts, cover image and group page.
 */
export const BulkCardSchema = Schema.Struct({
  ...CARD_FIELDS,
  count: Schema.Int,
  counts: BulkCountsSchema,
  cover_request_id: Schema.NullOr(Schema.String),
  kind: Schema.Literal('bulk'),
  status: BulkStatusSchema,
  view_url: Schema.String,
});

/**
 * Gallery card of a single generation; finished generations link to their result page.
 */
const SingleCardSchema = Schema.Struct({
  ...CARD_FIELDS,
  kind: Schema.optionalKey(Schema.Literal('single')),
});

/**
 * Any gallery card: a bulk or a single generation.
 */
export const GenerationCardSchema = Schema.Union([BulkCardSchema, SingleCardSchema]);

/**
 * One page of the gallery and the cursor of the next page.
 */
export const GalleryPageSchema = Schema.Struct({
  generations: Schema.Array(GenerationCardSchema),
  next_cursor: Schema.NullOr(Schema.String),
});

/**
 * History entry of a single generation: the layout and parent it was generated from.
 */
const HistoryEntrySchema = Schema.Struct({
  ...CARD_FIELDS,
  boxes: Schema.NullOr(Schema.Array(LayoutRowSchema)),
  parent: Schema.NullOr(ParentSchema),
  prompt: Schema.NullOr(Schema.String),
});

/**
 * One page of a draft's generation history, with the draft's own parent and the cursor of the next page.
 */
export const HistoryPageSchema = Schema.Struct({
  draft_id: Schema.String,
  generations: Schema.Array(Schema.Union([BulkCardSchema, HistoryEntrySchema])),
  next_cursor: Schema.NullOr(Schema.String),
  parent: Schema.NullOr(ParentSchema),
});
