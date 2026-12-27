import { Predicate, Struct } from 'effect';
import { addons, types } from 'storybook/manager-api';

import { followScheme, systemScheme } from '#src/shared/lib/color-scheme.ts';
import { brandTitle } from '#src/shared/model/brand-title.ts';
import { shellTheme } from '#src/shared/model/shell-theme.ts';
import { FittedCanvas } from '#src/shared/ui/fitted-canvas.ts';

/**
 * What the shell adds to Storybook is registered under.
 */
const ADDON_ID = 'shell/look';

/**
 * How wide the list of the parts is, in pixels: enough for a name four levels deep.
 */
const LIST_WIDTH = 264;

/**
 * The name of the repository, and the way up to the site this Storybook is a part of, where it is one, as the head of
 * the page says them (`frameHead`).
 */
const brand = () => {
  const name = document.querySelector<HTMLMetaElement>('meta[name="application-name"]')?.content ?? '';
  const way = document.querySelector<HTMLLinkElement>('link[rel="up"]')?.getAttribute('href');

  if (Predicate.isNullish(way)) {
    return {
      brandTitle: brandTitle(name, false),
      brandUrl: './',
    };
  }

  return {
    brandTarget: '_self',
    brandTitle: brandTitle(name, true),
    brandUrl: way,
  };
};

/**
 * Gives the frame the look in the scheme the reader's system has. The stories get the room: what is said about one is
 * opened by whoever wants it, and Storybook remembers that.
 */
const applyLook = () => {
  addons.setConfig({
    layout: {
      navSize: LIST_WIDTH,
      showPanel: false,
    },
    theme: Struct.assign(shellTheme(systemScheme()), brand()),
  });
};

followScheme(applyLook);

applyLook();

addons.register(ADDON_ID, () => {
  addons.add(`${ADDON_ID}/canvas`, {
    render: FittedCanvas,
    type: types.PREVIEW,
  });
});
