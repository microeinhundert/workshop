import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

/**
 * What a preview shows in place of its image once it could not be loaded: a crossed-out picture over "Preview
 * unavailable" for an image a person looks at (`labelled`), the picture alone for a small decorative image beside its
 * own label (`icon`), or nothing for a blurred backdrop (`blank`).
 */
const PreviewFallbackSchema = Schema.Literals(['blank', 'icon', 'labelled']);

/**
 * How soon a preview is wanted: the main picture first (`main`), a visible one at once (`visible`), a deferred one as
 * it comes near the screen (`deferred`).
 */
const PreviewPrioritySchema = Schema.Literals(['deferred', 'main', 'visible']);

/**
 * How soon a preview is wanted, as {@link PreviewPrioritySchema} reads it.
 */
export type PreviewPriority = typeof PreviewPrioritySchema.Type;

/**
 * Props of {@link PreviewImage}: the preview's address, its renderings (`srcset`) and the widths it is drawn at, its
 * text and class, what it shows once it could not be loaded, the class that places that fallback when it should not
 * simply fill the image's frame, and how soon it is wanted: deferred unless named otherwise.
 */
export const PreviewImageProps = Schema.Struct({
  alt: Schema.String,
  class: Schema.String,
  fallback: PreviewFallbackSchema,
  fallbackClass: Schema.optionalKey(Schema.String),
  priority: Schema.optionalKey(PreviewPrioritySchema),
  sizes: Schema.String,
  src: Schema.String,
  srcset: Schema.String,
});

/**
 * What a preview hears: its image failed to load, its image loaded, or the pause before trying it again ran out.
 */
export const PreviewImageMessage = UiSchema.TaggedEnum({
  CompletedWaitBeforeRetry: {},
  ErroredImage: {},
  LoadedImage: {},
});

/**
 * Where a preview is: loading its image (`loading`), showing its loaded image (`loaded`), pausing before it tries again
 * (`retrying`), or out of retries (`failed`), with how many retries it has made.
 */
export const PreviewImageModel = Schema.Struct({
  phase: Schema.Literals(['failed', 'loaded', 'loading', 'retrying']),
  retries: Schema.Finite,
});
