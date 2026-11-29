import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Horizontal-bar icon of taking one away.
 */
export const MinusIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(h.path.attr('d', 'M5.5 12h13'));
};
