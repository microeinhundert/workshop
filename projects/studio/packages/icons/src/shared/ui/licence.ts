import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Letter-c-in-a-circle icon of a licence.
 */
export const LicenceIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(h.circle.attr('cx', '12').attr('cy', '12').attr('r', '8.5'), h.path.attr('d', 'M14.5 9.75a3 3 0 1 0 0 4.5'));
};
