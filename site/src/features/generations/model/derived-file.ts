import { Schema } from 'effect';

import { Generation } from '@/features/generations/model/generation';
import { GenerationRefSchema } from '@/shared/model/identifiers';
import { DimensionsSchema, ImageBytesSchema } from '@/shared/model/images';

/**
 * A file stored for a generation that is only valid while the generation exists: its original, delivered with the
 * generation record that points at it, a cached preview variant, or the original's cached dimensions.
 */
export const DerivedFileSchema = Schema.TaggedUnion({
  Original: { generation: Generation, image: ImageBytesSchema },
  Preview: { image: ImageBytesSchema, key: Schema.String, ref: GenerationRefSchema },
  PreviewInfo: { dimensions: DimensionsSchema, ref: GenerationRefSchema, version: Schema.String },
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
