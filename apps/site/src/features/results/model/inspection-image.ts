import { ByteSize, Schema, Struct } from 'effect';

import { addressedInput, GenerationRefSchema } from '#src/shared/model/identifiers.ts';

/**
 * A saved generation to inspect, optionally at a larger detail-preview width.
 */
export const InspectionRequestSchema = addressedInput({
  width: Schema.optionalKey(Schema.Literals([960, 1600, 2048])),
});

/**
 * An inspection preview with its encoded pixels, kept out of JSON summaries.
 */
export const InspectionImageSchema = Schema.Struct({
  ...GenerationRefSchema.fields,
  data: Schema.Uint8ArrayFromBase64,
  mime: Schema.Literals(['image/jpeg', 'image/png', 'image/webp']),
  previewWidth: Schema.Int,
  size: Schema.Natural,
});

/**
 * The inspection metadata published as structured content and text, without pixels.
 */
export const InspectionSummarySchema = InspectionImageSchema.mapFields(Struct.omit(['data']));

/**
 * Largest encoded preview returned by one inspection, before base64 expansion.
 */
export const MAX_INSPECTION_BYTES = ByteSize.toNumberUnsafe(ByteSize.mebibytes(2));
