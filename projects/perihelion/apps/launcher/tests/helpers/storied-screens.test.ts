import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';

import { storiedScreens } from '#tests/helpers/storied-screens.ts';

/**
 * A module of stories whose meta names a screen, with the stories given.
 */
const storiesOf = (stories: string) => {
  return unindent`
    const meta = preview.meta({
      ...SCREEN_META,
      args: {
        screen: 'a ready Stage',
      },
      component: HeldLauncher,
      title: 'Screens/The Stage',
    });

    ${stories}
  `;
};

describe('storiedScreens', () => {
  it('finds the screen a story names itself, and not that of the meta it takes the place of', () => {
    const screens = storiedScreens(
      storiesOf(unindent`
        export const Playing = meta.story({
          args: {
            screen: 'a playing Show',
          },
          tags: ['picture'],
        });

        Playing.test('fits the smallest window', SMALLEST_WINDOW, fits);
      `),
    );

    assert.deepStrictEqual(screens, ['a playing Show']);
  });

  it('finds the screen a story takes from the meta', () => {
    const screens = storiedScreens(
      storiesOf(unindent`
        export const Ready = meta.story({
          tags: ['picture'],
        });

        export const Bare = meta.story();
      `),
    );

    assert.deepStrictEqual(screens, ['a ready Stage', 'a ready Stage']);
  });

  it('finds none where neither names one', () => {
    const screens = storiedScreens(unindent`
      const meta = preview.meta({
        component: AllScreens,
      });

      export const All = meta.story({
        name: 'All screens',
      });
    `);

    assert.deepStrictEqual(screens, []);
  });
});
