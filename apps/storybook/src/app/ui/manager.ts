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
 * The name of the repository, and the way up to the site this Storybook is a
 * part of, where it is one, as the head of the page says them (`frameHead`).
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
 * The look of the frame in the scheme the reader's system has.
 */
const look = () => {
  return Struct.assign(shellTheme(systemScheme()), brand());
};

// The stories get the room: what is said about one is opened by whoever wants it, and Storybook remembers that. Set
// once alone, as Storybook answers each call with the layout of the page's start.
addons.setConfig({
  layout: {
    navSize: LIST_WIDTH,
    showPanel: false,
  },
  theme: look(),
});

addons.register(ADDON_ID, (api) => {
  /**
   * Gives the frame its look anew, and leaves the list and the panel as the reader has them.
   */
  const applyLook = () => {
    api.setOptions({
      theme: look(),
    });
  };

  followScheme(applyLook);

  // The system may have changed since the module was read.
  applyLook();

  addons.add(`${ADDON_ID}/canvas`, {
    render: FittedCanvas,
    type: types.PREVIEW,
  });
});
