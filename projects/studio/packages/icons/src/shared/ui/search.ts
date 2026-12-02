import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Magnifying-glass icon of a search.
 */
export const SearchIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(h.circle.attr('cx', '11').attr('cy', '11').attr('r', '6.75'), h.path.attr('d', 'm16 16 4.5 4.5'));
};
