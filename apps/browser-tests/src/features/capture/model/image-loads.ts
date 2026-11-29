import { Array, Function, HashMap, Schema } from 'effect';

/**
 * One image of the page that loaded or failed to load, by its address.
 */
const ImageLoadSchema = Schema.Struct({
  failed: Schema.Boolean,
  src: Schema.String,
});

/**
 * One image of the page that loaded or failed to load, as {@link ImageLoadSchema} reads it.
 */
export type ImageLoad = typeof ImageLoadSchema.Type;

/**
 * Reads what `readImageLoads` returned from the page.
 */
export const decodeImageLoads = Schema.decodeUnknownEffect(Schema.Array(ImageLoadSchema));

/**
 * Whether the last load of any image failed, in the order the page loaded them: such an image is tried again by the
 * Site after a pause with nothing drawn in its place, so a screenshot taken now would catch it missing.
 */
export const hasFailedImage = (loads: readonly ImageLoad[]) => {
  const lastFailed = Array.reduce(loads, HashMap.empty<string, boolean>(), (last, load) => {
    return HashMap.set(last, load.src, load.failed);
  });

  return HashMap.some(lastFailed, Function.identity);
};
