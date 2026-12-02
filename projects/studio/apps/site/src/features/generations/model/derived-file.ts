import { Schema } from 'effect';

import { Generation } from '#src/features/generations/model/generation.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { DimensionsSchema, ImageBytesSchema } from '#src/shared/model/images.ts';
import { PreviewKeySchema } from '#src/shared/model/preview-key.ts';

/**
 * A file stored for a generation that is only valid while the generation exists: its original, delivered with the
 * generation record that points at it, a cached preview variant, or the original's cached dimensions.
 */
export const DerivedFileSchema = Schema.TaggedUnion({
  Original: {
    generation: Generation,
    image: ImageBytesSchema,
  },
  Preview: {
    image: ImageBytesSchema,
    key: PreviewKeySchema,
    ref: GenerationRefSchema,
  },
  PreviewInfo: {
    dimensions: DimensionsSchema,
    ref: GenerationRefSchema,
    version: Schema.String,
  },
});

/**
 * A file stored for a generation that is only valid while the generation exists.
 */
export type DerivedFile = typeof DerivedFileSchema.Type;

/**
 * The generation a derived file belongs to.
 */
export const derivedFileRef = DerivedFileSchema.match({
  Original: ({ generation }) => {
    return generation.ref;
  },
  Preview: ({ ref }) => {
    return ref;
  },
  PreviewInfo: ({ ref }) => {
    return ref;
  },
});
