import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Camera icon: a body with its lens.
 */
export const CameraIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(h.path.attr('d', 'M4.5 7.5h3l1.5-2.5h6L16.5 7.5h3a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1V8.5a1 1 0 0 1 1-1Z'), h.circle.attr('cx', '12').attr('cy', '13').attr('r', '3.5'));
};
