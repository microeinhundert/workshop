import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Open circle icon of an open catalogue: a ring that opens on its right, with a line running out through the gap.
 */
export const OpenCircleIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(h.path.attr('d', 'M18.4 7.6A8.5 8.5 0 1 0 20.5 12'), h.path.attr('d', 'M12 12h8.5'));
};
