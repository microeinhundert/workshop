import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Frame icon of an aspect ratio: a wide frame with a corner mark in it.
 */
export const AspectRatioIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(h.rect.attr('height', '13').attr('rx', '2.5').attr('width', '17').attr('x', '3.5').attr('y', '5.5'), h.path.attr('d', 'M7.5 12.5v-2.5h2.5'), h.path.attr('d', 'M16.5 11.5V14H14'));
};
