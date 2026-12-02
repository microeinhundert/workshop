import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Crossed-out eye icon of leaving out what has no evidence.
 */
export const EyeOffIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(h.path.attr('d', 'M4.5 12c1.8-3.4 4.5-5.25 7.5-5.25s5.7 1.85 7.5 5.25c-1.8 3.4-4.5 5.25-7.5 5.25S6.3 15.4 4.5 12Z'), h.circle.attr('cx', '12').attr('cy', '12').attr('r', '2.25'), h.path.attr('d', 'm5 5 14 14'));
};
