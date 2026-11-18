import { Schema } from 'effect';

/**
 * Shorthand for optional view-model fields, which are omitted rather than set to `undefined`.
 */
const optional = Schema.optionalKey;

/**
 * Number of members of a bulk generation in each status.
 */
export const BulkCountsSchema = Schema.Struct({
  active: Schema.Number,
  deleted: Schema.Number,
  failed: Schema.Number,
  queued: Schema.Number,
  ready: Schema.Number,
  unknown: Schema.Number,
});

/**
 * Number of members of a bulk generation in each status.
 */
export type BulkCounts = typeof BulkCountsSchema.Type;

/**
 * The prompt shown for a generation and where it came from.
 */
export const PromptDetailsSchema = Schema.Struct({
  source: Schema.Literals(['submitted', 'reconstructed', 'saved', 'unavailable']),
  text: Schema.String,
});

/**
 * The prompt shown for a generation and where it came from.
 */
export type PromptDetails = typeof PromptDetailsSchema.Type;

/**
 * Fields shared by every gallery card and bulk group item.
 */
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

/**
 * Gallery card of a single generation.
 */
const SingleCardSchema = Schema.Struct({
  ...CARD_FIELDS,
  kind: optional(Schema.Literal('single')),
});

/**
 * Gallery card of a bulk generation, with its member counts and cover image.
 */
const BulkCardSchema = Schema.Struct({
  ...CARD_FIELDS,
  count: Schema.Number,
  counts: BulkCountsSchema,
  cover_request_id: optional(Schema.NullOr(Schema.String)),
  kind: Schema.Literal('bulk'),
});

/**
 * Any gallery card: a bulk or a single generation.
 */
export const GenerationCardSchema = Schema.Union([BulkCardSchema, SingleCardSchema]);

/**
 * Any gallery card: a bulk or a single generation.
 */
export type GenerationCard = typeof GenerationCardSchema.Type;

/**
 * One page of the gallery and the cursor of the next page.
 */
export const GalleryPageSchema = Schema.Struct({
  generations: Schema.Array(GenerationCardSchema),
  next_cursor: Schema.NullOr(Schema.String),
});

/**
 * One page of the gallery and the cursor of the next page.
 */
export type GalleryPage = typeof GalleryPageSchema.Type;

/**
 * One member of a bulk generation as shown on its group page.
 */
export const GroupItemSchema = Schema.Struct({
  ...CARD_FIELDS,
  download_url: optional(Schema.String),
  error: Schema.NullOr(Schema.String),
  index: Schema.Number,
});

/**
 * One member of a bulk generation as shown on its group page.
 */
export type GroupItem = typeof GroupItemSchema.Type;

/**
 * An error that occurred while polling one bulk member, identified by the member's index.
 */
const PollErrorSchema = Schema.Struct({ index: Schema.Number, message: Schema.String });

/**
 * State of a bulk generation's group page, including how the browser should keep polling.
 */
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

/**
 * State of a bulk generation's group page, including how the browser should keep polling.
 */
export type GroupState = typeof GroupStateSchema.Type;

/**
 * Whether the user has connected an image provider credential.
 */
export const ConnectionStateSchema = Schema.Struct({ connected: Schema.Boolean });

/**
 * Whether the user has connected an image provider credential.
 */
export type ConnectionState = typeof ConnectionStateSchema.Type;
