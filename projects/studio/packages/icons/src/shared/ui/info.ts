import type { Html } from '@effect/ui/html';

import { OutlineIcon, OutlineIconDot } from '#src/shared/ui/outline-icon.ts';

/**
 * Letter-i-in-a-circle icon of more information.
 */
export const InfoIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(
    h.circle.attr('cx', '12').attr('cy', '12').attr('r', '8.5'),
    OutlineIconDot(h, {
      props: {
        x: 12,
        y: 7.75,
      },
    }),
    h.path.attr('d', 'M12 11.25v5'),
  );
};
