import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Archive icon of a public collection: a box with a lid and a handle.
 */
export const ArchiveIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(h.rect.attr('x', '4.5').attr('y', '4.5').attr('width', '15').attr('height', '4').attr('rx', '1.5'), h.path.attr('d', 'M6 8.5v8a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3v-8'), h.path.attr('d', 'M10 12.5h4'));
};
