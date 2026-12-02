import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Circling-arrows icon of a repeat.
 */
export const RepeatIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(h.path.attr('d', 'M3.5 12a8.5 8.5 0 0 1 14.51-6.01L20.5 8.5'), h.path.attr('d', 'M20.5 4v4.5H16'), h.path.attr('d', 'M20.5 12a8.5 8.5 0 0 1-14.51 6.01L3.5 15.5'), h.path.attr('d', 'M3.5 20v-4.5H8'));
};
