import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { BROWSER_CASE_TIMEOUT, scopedBlankPage, scopedBrowser } from '@microeinhundert/test-kit/browsers';
import { Effect } from 'effect';

import { measureSplitTableWords } from '#tests/helpers/in-page-line-breaks.ts';
import { measured } from '#tests/helpers/phone-browser.ts';

/**
 * A cell that holds ten characters of code on a line, which breaks anywhere where it has nothing else to break at.
 */
const PAGE_STYLE = 'code { display: block; width: 10ch; font: 16px monospace; overflow-wrap: anywhere; }';

/**
 * The code of a table's cell, and the words of it that stand on two lines.
 */
const CODES = [
  {
    code: '"kit/rules"',
    name: 'a word cut from its closing quote',
    split: ['"kit/rules⏎"'],
  },
  {
    code: '["committed","pushed"]',
    name: 'every word cut',
    split: ['["committe⏎d","pushed⏎"]'],
  },
  {
    code: '["one",<wbr>"two"]',
    name: 'nothing in a value broken after its comma',
    split: [],
  },
  {
    code: 'session-start',
    name: 'nothing in a name broken after its hyphen',
    split: [],
  },
  {
    code: 'setColour<wbr>Presets',
    name: 'nothing in a name broken before a capital',
    split: [],
  },
  {
    code: 'a <b>few</b> words of it',
    name: 'nothing in code broken between words',
    split: [],
  },
];

// The live clock, so that the cap of the measurement in the page
// runs out; the file system, where the browser is looked up.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('The words the code of a table splits, measured in a browser', (it) => {
  it.effect.each(CODES)(
    'finds $name',
    ({ code, split }) => {
      return Effect.gen(function* () {
        const browser = yield* scopedBrowser;
        const page = yield* scopedBlankPage(browser);

        yield* Effect.promise(() => {
          return page.setContent(`<style>${PAGE_STYLE}</style><div class="prose"><table><tr><td><code>${code}</code></td></tr></table></div>`);
        });

        const words = yield* measured({
          awaited: 'the words split in the code',
          measure: measureSplitTableWords,
          page,
          url: page.url(),
        });

        assert.deepStrictEqual(words, split);
      });
    },
    BROWSER_CASE_TIMEOUT,
  );
});
