import { Html } from '@effect/ui/html';
import { LookupTable } from '@studio/effect-kit';
import { Schema } from 'effect';

import { cardImage, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { ViewerSlide } from '#src/features/results/ui/viewer-slide/viewer-slide.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

/**
 * The images a test draws a slide of, by name: a ready one, one still generating and one that did not finish.
 */
export const IMAGES = LookupTable.make({
  failed: cardImage(
    imageCard('failed', {
      status: 'Failed',
    }),
  ),
  generating: cardImage(
    imageCard('generating', {
      status: 'Generating',
    }),
  ),
  ready: cardImage(
    imageCard('ready', {
      created: '2026-11-19',
    }),
  ),
} satisfies { readonly [Key in 'failed' | 'generating' | 'ready']: ViewerImage });

/**
 * Which of {@link IMAGES} the slide shows, whether as a stand-in, and whether it is on screen.
 */
export const SlideHostProps = Schema.Struct({
  image: Schema.Literals(['failed', 'generating', 'ready']),
  isPlaceholder: Schema.Boolean,
  isShown: Schema.Boolean,
});

/**
 * A component that draws one slide, the second of three.
 */
export const SlideHost = Html.component({
  message: Schema.Never,
  model: SlideHostProps,
  name: 'SlideHost',
  props: SlideHostProps,
}).make({
  init: ($) => {
    return $.props;
  },
  update: ($) => {
    return $.model;
  },
  view: (h, model) => {
    return h.main.children(
      ViewerSlide(h, {
        props: {
          image: LookupTable.get(IMAGES, model.image),
          isPlaceholder: model.isPlaceholder,
          isShown: model.isShown,
          position: '2 of 3',
          priority: 'visible',
        },
      }),
    );
  },
});
