import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Globe icon of a country: a circle with its equator and a meridian.
 */
export const GlobeIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(h.circle.attr('cx', '12').attr('cy', '12').attr('r', '8.5'), h.path.attr('d', 'M3.5 12h17'), h.path.attr('d', 'M12 3.5c2.4 2.4 3.6 5.2 3.6 8.5s-1.2 6.1-3.6 8.5c-2.4-2.4-3.6-5.2-3.6-8.5S9.6 5.9 12 3.5Z'));
};
