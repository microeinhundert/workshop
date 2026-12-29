import { Option } from 'effect';
import { useState } from 'react';

import type { LauncherScreen } from '#src/pages/launcher-page/screen-parts.ts';

/**
 * The screen that stood before the present one, as it last was, so that
 * it can fade out in place of being cut off: none until the first change.
 */
export const useLeavingScreen = (screen: LauncherScreen): Option.Option<LauncherScreen> => {
  const [shown, setShown] = useState({
    latest: screen,
    leaving: Option.none<LauncherScreen>(),
  });

  const { latest, leaving } = shown;

  // React renders again at once, before it shows anything of this render.
  if (latest !== screen) {
    setShown({
      latest: screen,
      leaving: latest.key === screen.key ? leaving : Option.some(latest),
    });
  }

  return leaving;
};
