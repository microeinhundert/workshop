// @vitest-environment happy-dom
import { assert, describe, it, onTestFinished } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { quiet, renderScoped, settled } from '@studio/test-kit/component-views.ts';
import { Array, DateTime, Effect, Option } from 'effect';
import { createElement } from 'remix/component';
import { render, type RenderResult } from 'remix/component/test';

import { type GalleryPageSchema, SingleCardSchema } from '#src/features/generations/model/gallery-views.ts';
import type { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import { Gallery } from '#src/features/generations/ui/gallery.tsx';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';
import { galleryQuery } from '#src/shared/rpc/studio-queries.ts';
import { stubStudioWorker } from '#tests/helpers/worker-rpc-stub.ts';

import card from '#src/features/generations/ui/generation-card/generation-card.module.css';
import pill from '@studio/ui/components/state-pill/state-pill.module.css';

/**
 * The Worker behind the gallery's Studio RPCs.
 */
const WORKER = stubStudioWorker();

/**
 * One page of the gallery.
 */
type GalleryPage = typeof GalleryPageSchema.Type;

/**
 * A saved single generation created on the given day.
 */
const entry = (requestId: string, created: string, status: typeof GenerationStatusSchema.Type = 'Ready') => {
  return SingleCardSchema.make({
    created: DateTime.makeUnsafe(created),
    draftId: DraftIdSchema.make('draft'),
    input: {
      prompt: 'A saved composition',
    },
    kind: 'single',
    requestId: RequestIdSchema.make(requestId),
    resolution: '2k',
    status,
  });
};

/**
 * Renders the newest gallery page as the server seeded it, removed when the test finishes, also after a failed
 * assertion.
 */
const renderGallery = (page: GalleryPage) => {
  const view = render(
    createElement(Gallery, {
      hydration: galleryQuery.seed({}, page),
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

describe('Gallery page', () => {
  it('shows one card per saved generation, in the order of its page', () => {
    const page = {
      generations: [entry('later', '2026-11-18'), entry('earlier', '2026-11-15')],
      nextCursor: Option.none(),
    };

    const view = renderGallery(page);

    assert.deepStrictEqual(textsOf(view, `.${card.date}`), ['18 Nov 2026', '15 Nov 2026']);
  });

  it('shows the saved status of each generation', () => {
    const page = {
      generations: [entry('job', '2026-11-18', 'Failed')],
      nextCursor: Option.none(),
    };

    const view = renderGallery(page);

    assert.deepStrictEqual(textsOf(view, `.${pill.pill}`), ['Failed']);
  });

  it('links to the next page through its cursor when more generations exist', () => {
    const page = {
      generations: [entry('job', '2026-11-18')],
      nextCursor: Option.some(ListingCursorSchema.make('next')),
    };

    const view = renderGallery(page);

    assertSome(Option.fromNullOr(view.$('#more')?.getAttribute('href')), '/generations?cursor=next');
  });

  it('invites a first composition when nothing is saved', () => {
    const page = {
      generations: [],
      nextCursor: Option.none(),
    };

    const view = renderGallery(page);

    assert.isNotNull(view.$('#empty-state'));
    assert.lengthOf(view.$$('article'), 0);
  });

  it.live('shows its seeded page without calling the Worker', () => {
    return Effect.gen(function* () {
      const page = {
        generations: [entry('job', '2026-11-01T10:00:00.000Z')],
        nextCursor: Option.none(),
      };

      WORKER.serve({});

      const view = yield* renderScoped(
        createElement(Gallery, {
          hydration: galleryQuery.seed({}, page),
          query: {},
        }),
      );

      yield* settled(() => {
        return view.$(`.${card.prompt}`) !== null;
      });
      yield* quiet(() => {
        return Array.isReadonlyArrayNonEmpty(WORKER.called());
      });

      assert.strictEqual(view.$(`.${card.prompt}`)?.textContent, 'A saved composition');
      assert.deepStrictEqual(WORKER.called(), []);
    });
  });
});
