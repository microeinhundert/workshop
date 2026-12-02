import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Crosshair icon of a precise position, the evidence of where a photograph was taken.
 */
export const CrosshairIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(h.circle.attr('cx', '12').attr('cy', '12').attr('r', '6.5'), h.path.attr('d', 'M12 3.5v4M12 16.5v4M3.5 12h4M16.5 12h4'));
};
