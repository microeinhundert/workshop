import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Slider icon of connection settings.
 */
export const ConnectionIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(h.path.attr('d', 'M3.5 7H6M12 7h8.5M3.5 17H12M18 17h2.5'), h.circle.attr('cx', '9').attr('cy', '7').attr('r', '3'), h.circle.attr('cx', '15').attr('cy', '17').attr('r', '3'));
};
