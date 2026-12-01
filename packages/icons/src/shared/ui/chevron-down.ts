import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Down-pointing chevron icon of an open choice or the next item below.
 */
export const ChevronDownIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(h.path.attr('d', 'M5 9l7 7 7-7'));
};
