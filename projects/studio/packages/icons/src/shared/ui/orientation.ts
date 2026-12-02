import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Turning-frame icon of an orientation: a wide frame under an arrow that turns it.
 */
export const OrientationIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(h.rect.attr('height', '10.5').attr('rx', '2').attr('width', '12').attr('x', '3.5').attr('y', '10'), h.path.attr('d', 'M12.5 5.5h4a2 2 0 0 1 2 2V10'), h.path.attr('d', 'm16.5 8 2 2 2-2'));
};
