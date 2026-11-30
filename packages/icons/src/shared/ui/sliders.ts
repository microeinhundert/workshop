import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Two-sliders icon of filters.
 */
export const SlidersIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(h.path.attr('d', 'M4.5 8h8M17 8h2.5M4.5 16H8M12.5 16h7'), h.circle.attr('cx', '14.75').attr('cy', '8').attr('r', '2.25'), h.circle.attr('cx', '10.25').attr('cy', '16').attr('r', '2.25'));
};
