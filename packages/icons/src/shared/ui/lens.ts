import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Lens icon of a camera model: a ring with the blades of its aperture.
 */
export const LensIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(h.circle.attr('cx', '12').attr('cy', '12').attr('r', '8.5'), h.circle.attr('cx', '12').attr('cy', '12').attr('r', '3'), h.path.attr('d', 'M12 3.5v5.5M19.4 7.75 14.6 10.5M19.4 16.25 14.6 13.5'));
};
