import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Left-pointing chevron icon of going back or to the previous item.
 */
export const ChevronLeftIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(h.path.attr('d', 'M15 5l-7 7 7 7'));
};
