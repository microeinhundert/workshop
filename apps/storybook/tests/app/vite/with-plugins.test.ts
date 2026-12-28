import { assert, describe, it } from '@effect/vitest';

import { withPlugins } from '#src/app/vite/with-plugins.ts';

/**
 * A plugin of Storybook's.
 */
const STORYBOOK_PLUGIN = {
  name: 'storybook',
};

/**
 * A plugin of the contributor's.
 */
const OWN_PLUGIN = {
  name: 'own',
};

describe('withPlugins', () => {
  it('adds the contributor’s plugins after Storybook’s and keeps the other settings', () => {
    const config = withPlugins([OWN_PLUGIN])({
      base: '/fixture-base/',
      plugins: [STORYBOOK_PLUGIN],
    });

    assert.deepStrictEqual(config, {
      base: '/fixture-base/',
      plugins: [STORYBOOK_PLUGIN, OWN_PLUGIN],
    });
  });

  it('stands on its own where the configuration has none', () => {
    assert.deepStrictEqual(withPlugins([OWN_PLUGIN])({}).plugins, [OWN_PLUGIN]);
  });
});
