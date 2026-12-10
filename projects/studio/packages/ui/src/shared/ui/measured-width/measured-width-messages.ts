import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

/**
 * Props of {@link MeasuredWidth}: the width in pixels its frame is taken to have until it is measured, as on the
 * server.
 */
export const MeasuredWidthProps = Schema.Struct({
  estimatedWidth: Schema.Finite,
});

/**
 * What the frame's width is known to be: none until it is measured.
 */
export const MeasuredWidthModel = Schema.Struct({
  width: Schema.NullOr(Schema.Finite),
});

/**
 * What a measured width hears: its frame was measured at a width.
 */
export const MeasuredWidthMessage = UiSchema.TaggedEnum({
  ResizedFrame: {
    width: Schema.Finite,
  },
});
