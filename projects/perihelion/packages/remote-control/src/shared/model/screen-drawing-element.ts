// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { LEVEL } from '#src/shared/model/channel-measures.ts';
import { pictureNumbersOf } from '#src/shared/model/picture-channel.ts';
import { ElementId } from '#src/shared/model/screen-measures.ts';
import { StageColour } from '#src/shared/model/stage-colour.ts';

/**
 * What a layer changes on one element of its drawing and on every one
 * within it. What it leaves out stays as the layer shows the drawing.
 */
export const ScreenDrawingElement = Schema.Struct({
  color: StageColour.annotate({
    description: 'The colour it has in place of its own. The innermost element’s counts.',
  }).pipe(Schema.optionalKey),
  draw: pictureNumbersOf(LEVEL)
    .annotate({
      description: 'How much of its lines is drawn, in place of the layer’s `Draw`. The innermost element’s counts.',
    })
    .pipe(Schema.optionalKey),
  id: ElementId.annotate({
    description: 'The element’s `id` in the SVG, letter for letter, given once in the list. While the drawing has no element of the `id`, it changes nothing.',
  }),
  level: pictureNumbersOf(LEVEL)
    .annotate({
      description: 'How strongly it shows, times that of the elements around it. A group fades as one, so its shapes do not show through each other. Left out, it shows in full.',
    })
    .pipe(Schema.optionalKey),
});

/**
 * What a layer changes on one element of its drawing.
 */
export type ScreenDrawingElement = typeof ScreenDrawingElement.Type;
