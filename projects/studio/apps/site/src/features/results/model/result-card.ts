import { Schema } from 'effect';

import { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * A preview picture as the card shows it: its encoded bytes as base64, and their image type.
 */
const ResultCardPreviewSchema = Schema.Struct({
  data: Schema.String,
  mime: Schema.String,
});

/**
 * One image of the result card: its generation, by its draft and request, and status, and why it failed when it did;
 * for a finished one when it was created, the type and size of its original, its preview while the tool result's budget
 * lasts, and the absolute URLs that download the original and open the result page.
 */
export const ResultCardImageSchema = Schema.Struct({
  created: Schema.optionalKey(Schema.DateTimeUtcFromString),
  detailsUrl: Schema.optionalKey(Schema.String),
  downloadUrl: Schema.optionalKey(Schema.String),
  draftId: DraftIdSchema,
  error: Schema.optionalKey(Schema.String),
  mime: Schema.optionalKey(Schema.String),
  preview: Schema.optionalKey(ResultCardPreviewSchema),
  requestId: RequestIdSchema,
  size: Schema.optionalKey(Schema.Natural),
  status: GenerationStatusSchema,
});

/**
 * The result card: its images in order, one for a single result and several for a group's grid.
 */
export const ResultCardSchema = Schema.Struct({
  images: Schema.Array(ResultCardImageSchema),
});

/**
 * The `_meta` of a tool result the result card shows: the card, delivered to the widget alone.
 */
export const ResultCardMetaSchema = Schema.Struct({
  'studio/resultCard': ResultCardSchema,
});

/**
 * What the Studio reads of a finished generation for its card: the fields of an image that come from storage.
 */
export type ResultCardFacts = Pick<typeof ResultCardImageSchema.Type, 'created' | 'mime' | 'preview' | 'requestId' | 'size'>;
