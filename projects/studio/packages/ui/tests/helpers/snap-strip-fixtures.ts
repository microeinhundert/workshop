import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Array, pipe, Schema } from 'effect';

import { type SlideId, SlideIdSchema, SnapStrip, SnapStripSlide } from '#src/shared/ui/snap-strip/snap-strip.ts';

/**
 * The seasons the album under test shows, one slide each.
 */
export const SEASONS: readonly SlideId[] = pipe(
  ['spring', 'summer', 'autumn'],
  Array.map((season) => {
    return SlideIdSchema.make(season);
  }),
);

/**
 * What the album under test hears: its strip brought another slide into view.
 */
export const AlbumMessage = UiSchema.TaggedEnum({
  Showed: {
    index: Schema.Finite,
  },
});

/**
 * Props of {@link SeasonStrip}: the slide it shows and the slide it opens at.
 */
export interface SeasonStripProps {
  readonly shown: number;
  readonly start: number;
}

/**
 * Options of {@link SeasonStrip}.
 */
export interface SeasonStripOptions {
  /**
   * The props of the strip.
   */
  readonly props: SeasonStripProps;
}

/**
 * The carousel of `SEASONS`, opened at `start` and showing `shown`.
 */
export const SeasonStrip = (h: Html.H<typeof AlbumMessage.Type>, options: SeasonStripOptions) => {
  const place = options.props;

  return SnapStrip(h, {
    onShow: (index) => {
      return AlbumMessage.Showed({
        index,
      });
    },
    props: {
      label: 'Seasons',
      nextLabel: 'Next season',
      previousLabel: 'Previous season',
      shown: place.shown,
      slides: SEASONS,
      start: place.start,
    },
    view: pipe(
      SEASONS,
      Array.map((id, index) => {
        return SnapStripSlide(h, {
          props: {
            id,
            label: `${id}, ${index + 1} of ${SEASONS.length}`,
          },
        }).children(h.p.children(id));
      }),
    ),
  });
};

/**
 * An album that opens its seasons at the second and keeps the slide its strip reports.
 */
export const Album = Html.component({
  message: AlbumMessage,
  model: Schema.Struct({
    shown: Schema.Finite,
  }),
  name: 'Album',
}).make({
  init: () => {
    return {
      shown: 1,
    };
  },
  update: {
    Showed: ($, { index }) => {
      return $.set({
        shown: index,
      });
    },
  },
  view: (h, model) => {
    return h.main.children(
      SeasonStrip(h, {
        props: {
          shown: model.shown,
          start: 1,
        },
      }),
    );
  },
});
