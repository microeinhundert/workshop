import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { BROWSER_CASE_TIMEOUT, scopedBlankPage, scopedBrowser } from '@microeinhundert/test-kit/browsers';
import { Array, Effect, String } from 'effect';

import { measureCutOff } from '#tests/helpers/in-page-fit.ts';
import { measured } from '#tests/helpers/phone-browser.ts';

/**
 * The box of a table that holds ten characters on one line, by its width in such characters, and what is said of the
 * table, the pixels left out, which the machine's font decides.
 */
const BOXES = [
  {
    characters: 10.1,
    name: 'a table that fits by less than another machine draws its letters wider',
    said: ['"kit/rules1" is … px wide in … px, its letters 0.03em wider'],
  },
  {
    characters: 11,
    name: 'nothing in a table with room to spare',
    said: [],
  },
];

// The live clock, so that the cap of the measurement in the page runs out; the file system, where the browser is looked
// up.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('What a page cuts off, measured in a browser', (it) => {
  it.effect.each(BOXES)(
    'finds $name, and leaves its letters as they were',
    ({ characters, said }) => {
      return Effect.gen(function* () {
        const browser = yield* scopedBrowser;
        const page = yield* scopedBlankPage(browser);

        yield* Effect.promise(() => {
          return page.setContent(`<style>div { overflow: auto; width: ${characters}ch; } table { border-spacing: 0; } td { padding: 0; } div, td { font: 16px monospace; }</style><div class="prose"><div><table><tr><td>kit/rules1</td></tr></table></div></div>`);
        });

        const cut = yield* measured({
          awaited: 'the tables that are cut',
          measure: measureCutOff,
          page,
          url: page.url(),
        });

        const spacing = yield* Effect.promise(() => {
          return page.locator('table').evaluate((table) => {
            return getComputedStyle(table).letterSpacing;
          });
        });

        assert.deepStrictEqual(Array.map(cut, String.replaceAll(/\d+ px/gu, '… px')), said);
        assert.strictEqual(spacing, 'normal');
      });
    },
    BROWSER_CASE_TIMEOUT,
  );
});
