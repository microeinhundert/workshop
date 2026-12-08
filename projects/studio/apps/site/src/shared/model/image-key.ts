import { Schema } from 'effect';

/**
 * The key of an image, as an address names it (`?image=` of a library URL) and a grid or the viewer keys it: its draft
 * and its request, joined by a hyphen.
 */
export const ImageKeySchema = Schema.NonEmptyString.pipe(Schema.brand('ImageKey'));

/**
 * The key of an image, branded by {@link ImageKeySchema}.
 */
export type ImageKey = typeof ImageKeySchema.Type;

/**
 * The keys of several images, as a selection of them holds them.
 */
export const ImageKeysSchema = Schema.Array(ImageKeySchema);
