import { Html } from '@effect/ui/html';
import { LookupTable } from '@microeinhundert/effect-kit';
import { Option, Schema } from 'effect';

import type { ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { ViewerSlide } from '#src/features/results/ui/viewer-slide/viewer-slide.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';
import { cardImage } from '#tests/helpers/card-image.ts';

/**
 * The images a test draws a slide of, by name: a ready one, one still generating, one that did not finish and one a
 * moderation refused.
 */
export const IMAGES = LookupTable.make<'failed' | 'generating' | 'moderated' | 'ready', ViewerImage>({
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
  moderated: cardImage(
    imageCard('moderated', {
      error: 'BFL moderation flagged: violence',
      status: 'Content Moderated',
    }),
  ),
  ready: cardImage(
    imageCard('ready', {
      created: '2026-11-19',
    }),
  ),
});

/**
 * Which of {@link IMAGES} the slide shows, whether as a stand-in, and whether it is on screen.
 */
export const SlideHostProps = Schema.Struct({
  image: Schema.Literals(['failed', 'generating', 'moderated', 'ready']),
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
          image: IMAGES.get(model.image),
          isPlaceholder: model.isPlaceholder,
          isShown: model.isShown,
          position: Option.some('2 of 3'),
          priority: 'visible',
        },
        retry: [h.button.attr('id', 'retry').children('Try again')],
      }),
    );
  },
});
