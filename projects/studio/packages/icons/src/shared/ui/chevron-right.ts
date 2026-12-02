import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Right-pointing chevron icon of going to the next item.
 */
export const ChevronRightIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(h.path.attr('d', 'M9 5l7 7-7 7'));
};
