import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Key icon of the connection.
 */
export const ConnectionIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(h.circle.attr('cx', '7.5').attr('cy', '16.5').attr('r', '3.5'), h.path.attr('d', 'M10 14 20 4M16 8l3 3M13 11l2 2'));
};
