import type { Html } from '@effect/ui/html';

import { OutlineIcon } from '#src/shared/ui/outline-icon.ts';

/**
 * Arrow-into-tray icon of a download.
 */
export const DownloadIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(h.path.attr('d', 'M12 3.5v12.25M6.75 10.5 12 15.75l5.25-5.25M4.5 20.5h15'));
};
