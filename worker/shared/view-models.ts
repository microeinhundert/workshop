import { Schema } from 'effect';
const optional = Schema.optionalKey;
export const BulkCountsSchema = Schema.Struct({
  ready: Schema.Number,
  queued: Schema.Number,
  active: Schema.Number,
  failed: Schema.Number,
  unknown: Schema.Number,
  deleted: Schema.Number,
});
export type BulkCounts = typeof BulkCountsSchema.Type;
export const PromptDetailsSchema = Schema.Struct({
  text: Schema.String,
  source: Schema.Literals(['submitted', 'reconstructed', 'saved', 'unavailable']),
});
export type PromptDetails = typeof PromptDetailsSchema.Type;
const cardFields = {
  draft_id: Schema.String,
  request_id: Schema.String,
  status: Schema.String,
  created: optional(Schema.NullOr(Schema.String)),
  prompt: optional(Schema.NullOr(Schema.String)),
  resolution: optional(Schema.String),
  view_url: optional(Schema.String),
  image_url: optional(Schema.String),
};
const SingleCardSchema = Schema.Struct({
  ...cardFields,
  kind: optional(Schema.Literal('single')),
});
const BulkCardSchema = Schema.Struct({
  ...cardFields,
  kind: Schema.Literal('bulk'),
  count: Schema.Number,
  counts: BulkCountsSchema,
  cover_request_id: optional(Schema.NullOr(Schema.String)),
});
export const GenerationCardSchema = Schema.Union([BulkCardSchema, SingleCardSchema]);
export type GenerationCard = typeof GenerationCardSchema.Type;
export const GalleryPageSchema = Schema.Struct({
  generations: Schema.Array(GenerationCardSchema),
  next_cursor: Schema.NullOr(Schema.String),
});
export type GalleryPage = typeof GalleryPageSchema.Type;
export const GroupItemSchema = Schema.Struct({
  ...cardFields,
  index: Schema.Number,
  error: Schema.NullOr(Schema.String),
  download_url: optional(Schema.String),
});
export type GroupItem = typeof GroupItemSchema.Type;
export const GroupStateSchema = Schema.Struct({
  ...BulkCardSchema.fields,
  items: Schema.Array(GroupItemSchema),
  prompt_details: PromptDetailsSchema,
  submission_remaining: Schema.Boolean,
  polling: Schema.Struct({
    continue_polling: Schema.Boolean,
    retry_after_seconds: Schema.NullOr(Schema.Number),
  }),
  next_poll_cursor: optional(Schema.Number),
  poll_errors: optional(
    Schema.Array(Schema.Struct({ index: Schema.Number, message: Schema.String })),
  ),
});
export type GroupState = typeof GroupStateSchema.Type;
export const ConnectionStateSchema = Schema.Struct({ connected: Schema.Boolean });
export type ConnectionState = typeof ConnectionStateSchema.Type;
