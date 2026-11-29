import type { Html } from '@effect/ui/html';

import { OutlineIcon, OutlineIconDot } from '#src/shared/ui/outline-icon.ts';

/**
 * Exclamation-in-a-circle icon of something that went wrong.
 */
export const AlertIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(
    h.circle.attr('cx', '12').attr('cy', '12').attr('r', '8.5'),
    h.path.attr('d', 'M12 7.75v5'),
    OutlineIconDot(h, {
      props: {
        x: 12,
        y: 16.25,
      },
    }),
  );
};
