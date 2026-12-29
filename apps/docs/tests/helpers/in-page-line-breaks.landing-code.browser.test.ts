import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { BROWSER_CASE_TIMEOUT, scopedBlankPage, scopedBrowser } from '@microeinhundert/test-kit/browsers';
import { Effect } from 'effect';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { CodeText } from '#src/shared/ui/landing-text.tsx';
import { measureSplitLandingNames } from '#tests/helpers/in-page-line-breaks.ts';
import { measured } from '#tests/helpers/phone-browser.ts';

/**
 * A line of code of ten letters' width, each ten pixels wide whatever the font, and the site's classes `CodeText` uses.
 */
const PAGE_STYLE =
  'code { display: block; width: 100px; font: 16px/20px monospace; letter-spacing: calc(10px - 1ch); } .inline-block { display: inline-block; } .max-w-full { max-width: 100%; } .wrap-anywhere { overflow-wrap: anywhere; } .break-all { word-break: break-all; }';

/**
 * A line of code as the landing page sets it.
 */
const codeText = (text: string) => {
  return `<figure><code>${renderToStaticMarkup(
    createElement(CodeText, {
      text,
    }),
  )}</code></figure>`;
};

/**
 * What a page shows, and the names found to break on it.
 */
const PAGES = [
  {
    body: '<figure><code class="break-all">install widgets</code></figure>',
    name: 'a word cut although a line holds it',
    problems: ['"widgets" breaks, though it is 70 px wide on a line of 100 px'],
  },
  {
    body: '<figure><code class="break-all">folder/widgets.ts</code></figure>',
    name: 'a piece of a path cut although a line holds it',
    problems: ['"widgets.ts" breaks, though it is 100 px wide on a line of 100 px'],
  },
  {
    body: codeText('install widgets'),
    name: 'nothing where a word goes to the next line whole',
    problems: [],
  },
  {
    body: codeText('add folder/widgets.ts'),
    name: 'nothing where a path wider than the line breaks after a slash',
    problems: [],
  },
  {
    body: codeText('a --kit=widgets'),
    name: 'nothing where a value stands below its flag',
    problems: [],
  },
  {
    body: codeText('widgets-of-acme'),
    name: 'nothing where a name alone is wider than the line',
    problems: [],
  },
  {
    body: '<figure><code>widgets</code><figcaption>Of <code class="break-all">install widgets</code></figcaption></figure>',
    name: 'nothing in the code of a caption',
    problems: [],
  },
  {
    body: '<p>No code</p>',
    name: 'a page without code',
    problems: ['the page shows no code in its header or in a figure'],
  },
];

// The live clock, so that the cap of the measurement in the page
// runs out; the file system, where the browser is looked up.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('The names the code of the landing page splits, measured in a browser', (it) => {
  it.effect.each(PAGES)(
    'finds $name',
    ({ body, problems }) => {
      return Effect.gen(function* () {
        const browser = yield* scopedBrowser;
        const page = yield* scopedBlankPage(browser);

        yield* Effect.promise(() => {
          return page.setContent(`<style>${PAGE_STYLE}</style>${body}`);
        });

        const split = yield* measured({
          awaited: 'the names split in the code',
          measure: measureSplitLandingNames,
          page,
          url: page.url(),
        });

        assert.deepStrictEqual(split, problems);
      });
    },
    BROWSER_CASE_TIMEOUT,
  );
});
