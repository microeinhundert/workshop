import { Schema } from 'effect';

/**
 * Reference to a stored image with its optional size and role metadata.
 */
export const ImageReferenceSchema = Schema.Struct({
  height: Schema.optional(Schema.Int),
  id: Schema.String,
  key: Schema.optional(Schema.String),
  mime: Schema.optional(Schema.String),
  purpose: Schema.optional(Schema.String),
  size_bytes: Schema.optional(Schema.Int),
  width: Schema.optional(Schema.Int),
});

/**
 * Reference to a stored image with its optional size and role metadata.
 */
export type ImageReference = typeof ImageReferenceSchema.Type;

/**
 * Pixel dimensions of an image.
 */
export const DimensionsSchema = Schema.Struct({
  height: Schema.Int,
  width: Schema.Int,
});

/**
 * Pixel dimensions of an image.
 */
export type Dimensions = typeof DimensionsSchema.Type;

/**
 * Image bytes together with their MIME type.
 */
export const ImageBytesSchema = Schema.Struct({
  data: Schema.Uint8Array,
  mime: Schema.String,
});

/**
 * Image bytes together with their MIME type.
 */
export type ImageBytes = typeof ImageBytesSchema.Type;

/**
 * The `file` argument of an attachment call as decoded: whatever JSON the host sent. The attachment adapter validates
 * it as a native file reference, so it can report a precise diagnostic.
 */
export const AttachmentFileInputSchema = Schema.Json;

/**
 * The `file` argument of an attachment call: absent, or whatever JSON the host sent.
 */
export type AttachmentFileInput = typeof AttachmentFileInputSchema.Type | undefined;
