import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Array, Function, Schema } from 'effect';

import { cardImage } from '#src/features/results/model/viewer-image.ts';
import { ViewerStage } from '#src/features/results/ui/viewer-stage/viewer-stage.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

/**
 * The two images the stage under test shows: one on screen and one beside it, so each slide's zoom mount is told
 * apart by whether it is on screen.
 */
export const IMAGES = Array.map(['first', 'second'], (requestId) => {
  return cardImage(imageCard(requestId));
});

/**
 * What the host is told: its strip brought another image into view.
 */
export const StageHostMessage = UiSchema.TaggedEnum({
  ShowedViewerStage: {
    index: Schema.Finite,
  },
});

/**
 * Whether the stage's Details sheet is open, whether its images are stand-ins, and whether they are fetched again.
 */
export const StageHostProps = Schema.Struct({
  isDetailsOpen: Schema.Boolean,
  isPlaceholder: Schema.Boolean,
  isWaiting: Schema.Boolean,
});

/**
 * A component that draws the stage of {@link IMAGES} opened at the second, with a close button and an actions slot
 * that names the image on screen, and keeps the image its strip reports.
 */
export const StageHost = Html.component({
  message: StageHostMessage,
  model: Schema.Struct({
    shown: Schema.Finite,
  }),
  name: 'StageHost',
  props: StageHostProps,
}).make({
  init: () => {
    return {
      shown: 1,
    };
  },
  update: {
    ShowedViewerStage: ($, { index }) => {
      return $.set({
        shown: index,
      });
    },
  },
  view: (h, model) => {
    return h.main.children(
      ViewerStage(h, {
        actions: (image) => {
          return [h.p.attr('id', 'actions').children(`Actions of ${image.label}`)];
        },
        close: h.button.attr('type', 'button').children('Close viewer'),
        onShow: (index) => {
          return StageHostMessage.ShowedViewerStage({
            index,
          });
        },
        props: {
          ...h.props,
          images: IMAGES,
          shown: model.shown,
        },
        retry: Function.constant([]),
      }),
    );
  },
});

/**
 * The props of a stage whose images are loaded.
 */
export const LOADED = {
  isDetailsOpen: false,
  isPlaceholder: false,
  isWaiting: false,
};
