import { Schema } from 'effect';

import { ImageReferenceSchema } from '@/shared/model/images';

/**
 * Roles an uploaded image can take on a draft.
 */
export const ImageRoleSchema = Schema.Literals(['scene', 'person', 'reference']);

/**
 * Roles an uploaded image can take on a draft.
 */
export type ImageRole = typeof ImageRoleSchema.Type;

/**
 * Additional reference image, which always carries its prompt key and purpose.
 */
export const OptionalReferenceSchema = Schema.Struct({
  ...ImageReferenceSchema.fields,
  key: Schema.String,
  purpose: Schema.String,
});

/**
 * Additional reference image, which always carries its prompt key and purpose.
 */
export type OptionalReference = typeof OptionalReferenceSchema.Type;

/**
 * The attached images of a draft or generation input: scene, person and optional references.
 */
export const ReferenceSetSchema = Schema.Struct({
  person: Schema.optional(ImageReferenceSchema),
  references: Schema.Array(OptionalReferenceSchema),
  scene: Schema.optional(ImageReferenceSchema),
});

/**
 * The attached images of a draft or generation input: scene, person and optional references.
 */
export type ReferenceSet = typeof ReferenceSetSchema.Type;
