import { Schema } from 'effect';

import { ImageIdSchema } from '#src/shared/model/identifiers.ts';
import { SceneProvenanceSchema } from '#src/shared/model/scene-provenance.ts';

/**
 * Reference to a stored image with its optional size and role metadata and, for a scene attached from a snapshot, the
 * provenance stored with it.
 */
export const ImageReferenceSchema = Schema.Struct({
  height: Schema.optionalKey(Schema.Int),
  id: ImageIdSchema,
  key: Schema.optionalKey(Schema.String),
  mime: Schema.optionalKey(Schema.String),
  provenance: Schema.optionalKey(SceneProvenanceSchema),
  purpose: Schema.optionalKey(Schema.String),
  size: Schema.optionalKey(Schema.Int),
  width: Schema.optionalKey(Schema.Int),
}).annotate({
  identifier: 'ImageReference',
});

/**
 * Reference to a stored image with its optional size, role metadata and provenance.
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
