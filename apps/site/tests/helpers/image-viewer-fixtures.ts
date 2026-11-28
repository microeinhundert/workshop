import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Array, Schema } from 'effect';

import { cardImage } from '#src/features/results/model/viewer-image.ts';
import { ImageViewer } from '#src/features/results/ui/image-viewer/image-viewer.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

/**
 * The one image the viewer under test shows.
 */
export const IMAGES = Array.map(['first'], (requestId) => {
  return cardImage(imageCard(requestId));
});

/**
 * What the host is told: its viewer asked to close or showed another image.
 */
export const ViewerHostMessage = UiSchema.TaggedEnum({
  RequestedCloseViewer: {},
  ShowedViewer: {
    index: Schema.Finite,
  },
});

/**
 * A component that draws the viewer of {@link IMAGES}, open while its Model says so, and closes it when asked.
 */
export const ViewerHost = Html.component({
  message: ViewerHostMessage,
  model: Schema.Struct({
    isOpen: Schema.Boolean,
  }),
  name: 'ViewerHost',
  props: Schema.Struct({
    isOpen: Schema.Boolean,
  }),
}).make({
  init: ($) => {
    return $.props;
  },
  update: {
    RequestedCloseViewer: ($) => {
      return $.set({
        isOpen: false,
      });
    },
    ShowedViewer: ($) => {
      return $.model;
    },
  },
  view: (h, model) => {
    return h.main.children(
      h.output.children(model.isOpen ? 'Open' : 'Closed'),
      ImageViewer(h, {
        actions: () => {
          return [];
        },
        onClose: ViewerHostMessage.RequestedCloseViewer(),
        onShow: (index) => {
          return ViewerHostMessage.ShowedViewer({
            index,
          });
        },
        props: {
          images: IMAGES,
          isOpen: model.isOpen,
          isPlaceholder: false,
          isWaiting: false,
          shown: 0,
        },
      }),
    );
  },
});
