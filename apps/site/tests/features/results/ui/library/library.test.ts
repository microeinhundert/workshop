// @vitest-environment happy-dom
import { assert, describe, it, onTestFinished } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { click, quiet, renderScoped, settled } from '@studio/test-kit/component-views.ts';
import { forgetCalls, recordedCalls } from '@studio/test-kit/scripted-operation.ts';
import { Array, Effect, Option } from 'effect';
import { createElement } from 'remix/component';
import { render, type RenderResult } from 'remix/component/test';

import type { ListingPage } from '#src/features/generations/model/listing-views.ts';
import { Library } from '#src/features/results/ui/library/library.tsx';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';
import { imagesQuery } from '#src/shared/rpc/client/studio-queries.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';
import { stubPageUrl } from '#tests/helpers/page-url-stub.ts';
import { stubStudioWorker } from '#tests/helpers/worker-rpc-stub.ts';

import grid from '#src/features/results/ui/image-grid/image-grid.module.css';
import tile from '#src/features/results/ui/image-tile/image-tile.module.css';
import aura from '@studio/ui/components/thinking-aura/thinking-aura.module.css';

/**
 * The Worker behind the library's Studio RPCs.
 */
const WORKER = stubStudioWorker();

/**
 * The address the test renderer gives the page the library renders in.
 */
const TEST_PAGE_ADDRESS = '/';

/**
 * The address updates the library's viewer asks for.
 */
const PAGE_URL = stubPageUrl();

/**
 * One page of the library.
 */
type LibraryPage = ListingPage;

/**
 * Renders the newest library page as the server seeded it, removed when the test finishes, also after a failed
 * assertion.
 */
const renderLibrary = (page: LibraryPage) => {
  const view = render(
    createElement(Library, {
      hydration: imagesQuery.seed({}, page),
      query: {},
    }),
  );

  onTestFinished(view.cleanup);

  return view;
};

/**
 * Text of every element matching a selector.
 */
const textsOf = (view: RenderResult, selector: string) => {
  return Array.map(Array.fromIterable(view.$$(selector)), (element) => {
    return element.textContent;
  });
};

/**
 * The address of every tile that links to its image's page.
 */
const tileLinks = (view: RenderResult) => {
  return Array.map(Array.fromIterable(view.$$(`a.${tile.tile}`)), (element) => {
    return element.getAttribute('href');
  });
};

describe('Library page', () => {
  it('shows one tile per image in the order of its page, each linking to its image', () => {
    const view = renderLibrary({
      generations: [
        imageCard('later', {
          created: '2026-11-18',
        }),
        imageCard('earlier', {
          created: '2026-11-15',
        }),
      ],
      nextCursor: Option.none(),
    });

    assert.deepStrictEqual(tileLinks(view), ['/results/draft/later', '/results/draft/earlier']);
  });

  it('sections its images by the day they were made', () => {
    const view = renderLibrary({
      generations: [
        imageCard('evening', {
          created: '2026-11-18T20:00:00Z',
        }),
        imageCard('morning', {
          created: '2026-11-18T08:00:00Z',
        }),
        imageCard('earlier', {
          created: '2026-11-15',
        }),
      ],
      nextCursor: Option.none(),
    });

    assert.deepStrictEqual(textsOf(view, `.${grid.label}`), ['Nov 18, 2026', 'Nov 15, 2026']);
  });

  it('names the images still generating over a thinking aura and those that did not finish on a red ground', () => {
    const view = renderLibrary({
      generations: [
        imageCard('running', {
          created: '2026-11-18',
          status: 'Generating',
        }),
        imageCard('broken', {
          created: '2026-11-18',
          status: 'Failed',
        }),
      ],
      nextCursor: Option.none(),
    });

    assert.deepStrictEqual([textsOf(view, `.${tile.state}:has(.${aura.aura}) .${tile.stateText}`), textsOf(view, `.${tile.state}.${tile.failed} .${tile.stateText}`)], [['Generating'], ["Didn't finish"]]);
  });

  it('counts its images and links to older ones through its cursor', () => {
    const view = renderLibrary({
      generations: [
        imageCard('job', {
          created: '2026-11-18',
        }),
      ],
      nextCursor: Option.some(ListingCursorSchema.make('next')),
    });

    assert.include(view.$('header')?.textContent, '1 image · more below');
    assertSome(Option.fromNullOr(view.$('#more')?.getAttribute('href')), '/library?cursor=next');
  });

  it('invites a first composition when nothing is saved', () => {
    const view = renderLibrary({
      generations: [],
      nextCursor: Option.none(),
    });

    assert.strictEqual(view.$('#empty-state h2')?.textContent, 'Your library starts here');
    assert.lengthOf(view.$$(`.${tile.tile}`), 0);
  });

  it.live('shows its seeded page without calling the Worker', () => {
    return Effect.gen(function* () {
      WORKER.serve({});

      const view = yield* renderScoped(
        createElement(Library, {
          hydration: imagesQuery.seed(
            {},
            {
              generations: [
                imageCard('job', {
                  created: '2026-11-01T10:00:00.000Z',
                }),
              ],
              nextCursor: Option.none(),
            },
          ),
          query: {},
        }),
      );

      yield* settled(() => {
        return view.$(`.${tile.tile}`) !== null;
      });
      yield* quiet(() => {
        return Array.isReadonlyArrayNonEmpty(WORKER.called());
      });

      assert.deepStrictEqual(WORKER.called(), []);
    });
  });

  it.live('opens the viewer over the grid with a slide for every image when a tile is pressed', () => {
    return Effect.gen(function* () {
      WORKER.serve({});

      const view = yield* renderScoped(
        createElement(Library, {
          hydration: imagesQuery.seed(
            {},
            {
              generations: [
                imageCard('later', {
                  created: '2026-11-18',
                }),
                imageCard('earlier', {
                  created: '2026-11-15',
                }),
              ],
              nextCursor: Option.none(),
            },
          ),
          query: {},
        }),
      );

      yield* click(view, `a.${tile.tile}[href="/results/draft/earlier"]`, (shown) => {
        return shown.$('dialog#viewer[open]') !== null;
      });

      assert.deepStrictEqual(
        Array.map(Array.fromIterable(view.$$('[aria-roledescription="slide"]')), (slide) => {
          return slide.getAttribute('aria-label');
        }),
        ['Image from Nov 18, 2026, 12:00 AM UTC, 1 of 2', 'Image from Nov 15, 2026, 12:00 AM UTC, 2 of 2'],
      );
    });
  });

  it.live("shows the pressed image's own page as the address while the viewer is open, and the library's once it closes", () => {
    return Effect.gen(function* () {
      WORKER.serve({});
      forgetCalls(PAGE_URL);

      const view = yield* renderScoped(
        createElement(Library, {
          hydration: imagesQuery.seed(
            {},
            {
              generations: [imageCard('later'), imageCard('earlier')],
              nextCursor: Option.none(),
            },
          ),
          query: {},
        }),
      );

      yield* click(view, `a.${tile.tile}[href="/results/draft/earlier"]`, (shown) => {
        return shown.$('dialog#viewer[open]') !== null;
      });

      yield* click(view, '#viewer-close', (shown) => {
        return shown.$('dialog#viewer[open]') === null;
      });

      assert.deepStrictEqual(recordedCalls(PAGE_URL), [
        [
          '/results/draft/earlier',
          {
            history: 'replace',
          },
        ],
        [
          TEST_PAGE_ADDRESS,
          {
            history: 'replace',
          },
        ],
      ]);
    });
  });

  it.live('steps through the viewer with the arrow keys, leaving other keys to the browser', () => {
    return Effect.gen(function* () {
      WORKER.serve({});

      const view = yield* renderScoped(
        createElement(Library, {
          hydration: imagesQuery.seed(
            {},
            {
              generations: [imageCard('later'), imageCard('earlier')],
              nextCursor: Option.none(),
            },
          ),
          query: {},
        }),
      );

      yield* click(view, `a.${tile.tile}[href="/results/draft/later"]`, (shown) => {
        return shown.$('dialog#viewer[open]') !== null;
      });

      const handled = Array.map(['ArrowRight', 'ArrowLeft', 'Enter'], (key) => {
        const press = new KeyboardEvent('keydown', {
          bubbles: true,
          cancelable: true,
          key,
        });

        view.$('[aria-roledescription="carousel"]')?.dispatchEvent(press);

        return press.defaultPrevented;
      });

      assert.deepStrictEqual(handled, [true, true, false]);
    });
  });
});
