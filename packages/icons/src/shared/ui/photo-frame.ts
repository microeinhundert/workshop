import type { Html } from '@effect/ui/html';

import { OutlineIcon, OutlineIconDot } from '#src/shared/ui/outline-icon.ts';

/**
 * Photo frame icon of a photo-sharing site: a framed picture of a hill under a sun.
 */
export const PhotoFrameIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(
    h.rect.attr('x', '4.5').attr('y', '4.5').attr('width', '15').attr('height', '15').attr('rx', '3'),
    h.path.attr('d', 'M5 16.5l4.5-4.5 3.5 3.5 2-2 4 4'),
    OutlineIconDot(h, {
      props: {
        x: 15.5,
        y: 9,
      },
    }),
  );
};
