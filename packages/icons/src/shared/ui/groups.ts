import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Stacked-folder icon of groups.
 */
export const GroupsIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(h.rect.attr('height', '11.5').attr('rx', '3').attr('width', '17').attr('x', '3.5').attr('y', '9'), h.path.attr('d', 'M6.5 6.25h11M9.5 3.5h5'));
};
