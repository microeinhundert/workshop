import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Diagonal cross icon of closing or dismissing something.
 */
export const CloseIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(h.path.attr('d', 'M7 7l10 10M17 7L7 17'));
};
