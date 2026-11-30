import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Four-cornered icon of a size, drawn as a frame that opens at its corners.
 */
export const ExpandIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(h.path.attr('d', 'M9 3.5H5.5a2 2 0 0 0-2 2V9'), h.path.attr('d', 'M15 3.5h3.5a2 2 0 0 1 2 2V9'), h.path.attr('d', 'M9 20.5H5.5a2 2 0 0 1-2-2V15'), h.path.attr('d', 'M15 20.5h3.5a2 2 0 0 0 2-2V15'));
};
