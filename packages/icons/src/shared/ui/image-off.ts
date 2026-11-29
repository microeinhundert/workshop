import type { Html } from '@effect/ui/html';

import { OutlineIcon, OutlineIconDot } from '#src/shared/ui/outline-icon.ts';

/**
 * Crossed-out picture icon of an image that could not be loaded.
 */
export const ImageOffIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(
    h.path.attr('d', 'M8 3.5h9.5a3 3 0 0 1 3 3V16'),
    h.path.attr('d', 'M16 20.5H6.5a3 3 0 0 1-3-3V8'),
    h.path.attr('d', 'M3.5 16.5 7.5 12.5l3 2.5'),
    OutlineIconDot(h, {
      props: {
        x: 15.5,
        y: 8.5,
      },
    }),
    h.path.attr('d', 'M3.5 3.5 20.5 20.5'),
  );
};
