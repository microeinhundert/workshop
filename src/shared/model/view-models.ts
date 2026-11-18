import { Schema } from 'effect';

const optional = Schema.optionalKey;

export const BulkCountsSchema = Schema.Struct({
  active: Schema.Number,
  deleted: Schema.Number,
  failed: Schema.Number,
  queued: Schema.Number,
  ready: Schema.Number,
  unknown: Schema.Number,
});

export type BulkCounts = typeof BulkCountsSchema.Type;

export const PromptDetailsSchema = Schema.Struct({
  source: Schema.Literals(['submitted', 'reconstructed', 'saved', 'unavailable']),
  text: Schema.String,
});

export type PromptDetails = typeof PromptDetailsSchema.Type;

const CARD_FIELDS = {
  created: optional(Schema.NullOr(Schema.String)),
  draft_id: Schema.String,
  image_url: optional(Schema.String),
  prompt: optional(Schema.NullOr(Schema.String)),
  request_id: Schema.String,
  resolution: optional(Schema.String),
  status: Schema.String,
  view_url: optional(Schema.String),
};

const SingleCardSchema = Schema.Struct({
  ...CARD_FIELDS,
  kind: optional(Schema.Literal('single')),
});

const BulkCardSchema = Schema.Struct({
  ...CARD_FIELDS,
  count: Schema.Number,
  counts: BulkCountsSchema,
  cover_request_id: optional(Schema.NullOr(Schema.String)),
  kind: Schema.Literal('bulk'),
});

export const GenerationCardSchema = Schema.Union([BulkCardSchema, SingleCardSchema]);

export type GenerationCard = typeof GenerationCardSchema.Type;

export const GalleryPageSchema = Schema.Struct({
  generations: Schema.Array(GenerationCardSchema),
  next_cursor: Schema.NullOr(Schema.String),
});

export type GalleryPage = typeof GalleryPageSchema.Type;

export const GroupItemSchema = Schema.Struct({
  ...CARD_FIELDS,
  download_url: optional(Schema.String),
  error: Schema.NullOr(Schema.String),
  index: Schema.Number,
});

export type GroupItem = typeof GroupItemSchema.Type;

const PollErrorSchema = Schema.Struct({ index: Schema.Number, message: Schema.String });

export const GroupStateSchema = Schema.Struct({
  ...BulkCardSchema.fields,
  items: Schema.Array(GroupItemSchema),
  next_poll_cursor: optional(Schema.Number),
  poll_errors: optional(Schema.Array(PollErrorSchema)),
  polling: Schema.Struct({
    continue_polling: Schema.Boolean,
    retry_after_seconds: Schema.NullOr(Schema.Number),
  }),
  prompt_details: PromptDetailsSchema,
  submission_remaining: Schema.Boolean,
});

export type GroupState = typeof GroupStateSchema.Type;

export const ConnectionStateSchema = Schema.Struct({ connected: Schema.Boolean });

export type ConnectionState = typeof ConnectionStateSchema.Type;
