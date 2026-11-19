import { Schema } from 'effect';

import { ParentSchema } from '@/features/drafts/model/composition-fields';
import { LayoutRowSchema } from '@/features/drafts/model/layout-rows';
import { ResolutionSchema } from '@/features/drafts/model/resolution';
import { GenerationStatusSchema } from '@/features/generations/model/generation-status';
import { GroupStatusSchema } from '@/features/generations/model/group-status';
import { GroupCountsSchema } from '@/shared/model/group-counts';
import { IdentifierSchema } from '@/shared/model/identity';

/**
 * Fields every gallery and history card shows: when and how the generation was made, its status and prompt,
 * plus its preview image and page once available. Cards narrow these fields; their order is the order of the
 * hydrated page props.
 */
const CARD_FIELDS = {
  created: Schema.DateTimeUtcFromString,
  draft_id: IdentifierSchema,
  image_url: Schema.optionalKey(Schema.String),
  prompt: Schema.String,
  request_id: IdentifierSchema,
  resolution: ResolutionSchema,
  status: GenerationStatusSchema,
  view_url: Schema.optionalKey(Schema.String),
};

/**
 * Gallery card of a generation group, with its member counts, cover image and group page.
 */
export const GroupCardSchema = Schema.Struct({
  ...CARD_FIELDS,
  count: Schema.Int,
  counts: GroupCountsSchema,
  cover_request_id: Schema.NullOr(Schema.String),
  kind: Schema.Literal('bulk'),
  status: GroupStatusSchema,
  view_url: Schema.String,
});

/**
 * Gallery card of a single generation; finished generations link to their result page.
 */
export const SingleCardSchema = Schema.Struct({
  ...CARD_FIELDS,
  kind: Schema.optionalKey(Schema.Literal('single')),
});

/**
 * Any gallery card: a group or a single generation.
 */
export const GenerationCardSchema = Schema.Union([GroupCardSchema, SingleCardSchema]);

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
  generations: Schema.Array(Schema.Union([GroupCardSchema, HistoryEntrySchema])),
  next_cursor: Schema.NullOr(Schema.String),
  parent: Schema.NullOr(ParentSchema),
});
