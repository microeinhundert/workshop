import { Mount } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Option } from 'effect';

import { boxWidths } from '#src/shared/lib/box-widths.ts';
import { MeasuredWidthMessage, MeasuredWidthModel, MeasuredWidthProps } from '#src/shared/ui/measured-width/measured-width-messages.ts';

/**
 * Reports the width of the element's content box as it starts and each time it is resized.
 */
const TrackWidth = Mount.makeStream('TrackWidth', {}, (node: HTMLElement) => {
  return boxWidths(node);
});

/**
 * A headless component that knows how wide its frame is: the consumer draws the frame with `frame`, an element the
 * component measures as it is resized, and lays out what it holds by `width`, the measured width, or the
 * `estimatedWidth` until the frame is measured, as on the server and on a host that runs no mounts.
 */
export const MeasuredWidth = Html.component({
  message: MeasuredWidthMessage,
  model: MeasuredWidthModel,
  name: 'MeasuredWidth',
  props: MeasuredWidthProps,
  restore: false,
}).make({
  init: () => {
    return MeasuredWidthModel.make({
      width: null,
    });
  },
  parts: (parts, model) => {
    return {
      frame: parts.part('div', (frame) => {
        return frame.onMount(
          TrackWidth().pipe(
            Mount.map((width) => {
              return MeasuredWidthMessage.ResizedFrame({
                width,
              });
            }),
          ),
        );
      }),
      width: Option.getOrElse(Option.fromNullOr(model.width), () => {
        return parts.props.estimatedWidth;
      }),
    };
  },
  update: ($, message) => {
    return MeasuredWidthMessage.match(message, {
      ResizedFrame: ({ width }) => {
        return $.evolve({
          width,
        });
      },
    });
  },
});
