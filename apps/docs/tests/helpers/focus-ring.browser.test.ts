import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { BROWSER_CASE_TIMEOUT, scopedBlankPage, scopedBrowser } from '@microeinhundert/test-kit/browsers';
import { Effect } from 'effect';

import { ringProblems } from '#tests/helpers/focus-ring.ts';
import { measureFocus } from '#tests/helpers/in-page-focus.ts';
import { measured } from '#tests/helpers/phone-browser.ts';

/**
 * A button on a dark page whose ring is as the site's focus style draws it: two pixels of the ring's colour, round and
 * clear of the edge. Each case changes one thing of it.
 */
const PAGE_STYLE = ':root { --color-fd-ring: #ff6ba6; } body { background: #07080f; padding: 20px; } button { background: none; border: 0; border-radius: 6px; outline: 2px solid var(--color-fd-ring); outline-offset: 3px; }';

/**
 * A button drawn with a ring, and what is wrong with the ring.
 */
const RINGS = [
  {
    body: '<button>Copy</button>',
    name: 'nothing wrong with a ring in the site’s style',
    problems: [],
    style: '',
  },
  {
    body: '<button>Copy</button>',
    name: 'an outline that is not drawn',
    problems: ['it has no outline'],
    style: 'button { outline-width: 0; }',
  },
  {
    body: '<button>Copy</button>',
    name: 'an outline of one pixel',
    problems: ['its outline is solid and 1 px wide'],
    style: 'button { outline-width: 1px; }',
  },
  {
    body: '<button>Copy</button>',
    name: 'another colour than the ring’s',
    problems: ["its outline is rgb(153, 200, 255), not the project's rgb(255, 107, 166)"],
    style: 'button { outline-color: rgb(153, 200, 255); }',
  },
  {
    body: '<button>Copy</button>',
    name: 'square corners',
    problems: ['its outline has square corners'],
    style: 'button { border-radius: 0; }',
  },
  {
    body: '<button>Copy</button>',
    name: 'a shadow that draws the ring again',
    problems: ['its shadow draws a second ring'],
    style: 'button { box-shadow: 0 0 0 2px var(--color-fd-ring); }',
  },
  {
    body: '<button>Copy</button>',
    name: 'too little contrast against what is behind it',
    problems: ['its outline has 2.65:1 against what is behind it'],
    style: 'body { background: #fff; }',
  },
  {
    body: '<button>Copy</button>',
    name: 'a contrast just below 3:1, said as it is',
    problems: ['its outline has 2.99:1 against what is behind it'],
    style: 'body { background: rgb(41, 88, 90); }',
  },
  {
    body: '<div style="overflow: hidden"><button>Copy</button></div>',
    name: 'a box that clips it',
    problems: ['its outline is cut off by a box around it'],
    style: '',
  },
  {
    body: '<div style="overflow: hidden"><button>Copy</button></div>',
    name: 'nothing wrong with a ring inside the box that clips',
    problems: [],
    style: 'button { outline-offset: -2px; }',
  },
  {
    body: '<button><span data-focus-part>Copy</span></button>',
    name: 'nothing wrong with a ring on the part of the button that carries it',
    problems: [],
    style: 'button { outline: none; border-radius: 0; } span { border-radius: 6px; outline: 2px solid var(--color-fd-ring); }',
  },
  {
    body: '<button>Copy</button>',
    name: 'nothing wrong with a ring on a box over the button',
    problems: [],
    style: 'button { position: relative; outline: none; } button::after { position: absolute; inset: 2px; border-radius: 6px; outline: 2px solid var(--color-fd-ring); content: ""; }',
  },
];

// The live clock, so that the cap of the measurement in the page runs out; the file system, where the browser is looked
// up.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('The problems of the ring round the focused element, measured in a browser', (it) => {
  it.effect.each(RINGS)(
    'finds $name',
    ({ body, problems, style }) => {
      return Effect.gen(function* () {
        const browser = yield* scopedBrowser;

        const page = yield* scopedBlankPage(browser);

        yield* Effect.promise(() => {
          return page.setContent(`<style>${PAGE_STYLE}${style}</style>${body}`);
        });

        yield* Effect.promise(() => {
          return page.keyboard.press('Tab');
        });

        const stop = yield* measured({
          awaited: 'the ring of the button',
          measure: measureFocus,
          page,
          url: page.url(),
        });

        assert.isNotNull(stop);
        assert.deepStrictEqual(ringProblems(stop), problems);
      });
    },
    BROWSER_CASE_TIMEOUT,
  );
});
