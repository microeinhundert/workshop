import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Array, Function, Schema } from 'effect';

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
 * What the host is told: its viewer asked to close, finished closing or showed another image.
 */
export const ViewerHostMessage = UiSchema.TaggedEnum({
  ClosedViewer: {},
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
    hasClosedOut: Schema.Boolean,
    isOpen: Schema.Boolean,
  }),
  name: 'ViewerHost',
  props: Schema.Struct({
    initialIsOpen: Schema.Boolean,
  }),
}).make({
  init: ($) => {
    return {
      hasClosedOut: false,
      isOpen: $.props.initialIsOpen,
    };
  },
  update: {
    ClosedViewer: ($) => {
      return $.evolve({
        hasClosedOut: true,
      });
    },
    RequestedCloseViewer: ($) => {
      return $.evolve({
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
      h.p.children(model.hasClosedOut ? 'Close played out' : ''),
      ImageViewer(h, {
        actions: Function.constant([]),
        onClose: ViewerHostMessage.RequestedCloseViewer(),
        onClosed: ViewerHostMessage.ClosedViewer(),
        onShow: (index) => {
          return ViewerHostMessage.ShowedViewer({
            index,
          });
        },
        props: {
          images: IMAGES,
          isDetailsOpen: false,
          isOpen: model.isOpen,
          isPlaceholder: false,
          isWaiting: false,
          shown: 0,
        },
        retry: Function.constant([]),
      }),
    );
  },
});
