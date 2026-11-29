import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Four-tile grid icon of an image library.
 */
export const LibraryIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(
    h.rect.attr('height', '6').attr('rx', '1.5').attr('width', '6').attr('x', '3.5').attr('y', '3.5'),
    h.rect.attr('height', '6').attr('rx', '1.5').attr('width', '6').attr('x', '14.5').attr('y', '3.5'),
    h.rect.attr('height', '6').attr('rx', '1.5').attr('width', '6').attr('x', '3.5').attr('y', '14.5'),
    h.rect.attr('height', '6').attr('rx', '1.5').attr('width', '6').attr('x', '14.5').attr('y', '14.5'),
  );
};
