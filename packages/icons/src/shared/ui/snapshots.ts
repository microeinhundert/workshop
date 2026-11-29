import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Landscape photograph icon of the Snapshot Finder: a frame holding a sun over a ridge.
 */
export const SnapshotsIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(
    h.rect.attr('height', '15').attr('rx', '3').attr('width', '17').attr('x', '3.5').attr('y', '4.5'),
    h.circle.attr('cx', '9').attr('cy', '9.5').attr('r', '1.75'),
    h.path.attr('d', 'M3.5 16.5L9 12l3.5 3 3-2.5 5 4'),
  );
};
