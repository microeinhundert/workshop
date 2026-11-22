// @vitest-environment happy-dom
import { assert, describe, it, onTestFinished } from '@effect/vitest';
import { Array, DateTime, Option } from 'effect';
import { createElement } from 'remix/component';
import { render, type RenderResult } from 'remix/component/test';

import { type GalleryPageSchema, type GalleryPositionSchema, SingleCardSchema } from '#src/features/generations/model/gallery-views.ts';
import { Gallery } from '#src/features/generations/ui/gallery.tsx';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';
import { favoritesQuery } from '#src/shared/rpc/studio-queries.ts';

import toolbar from '#src/features/generations/ui/collection-toolbar/collection-toolbar.module.css';
import toggle from '#src/features/generations/ui/favorite-toggle/favorite-toggle.module.css';
import pagination from '#src/features/generations/ui/gallery-pagination/gallery-pagination.module.css';

/**
 * A favorite single generation, marked on the given day.
 */
const favorite = (requestId: string, favoritedAt: string) => {
  return SingleCardSchema.make({
    created: DateTime.makeUnsafe('2026-11-01'),
    draftId: DraftIdSchema.make('draft'),
    favoritedAt: DateTime.makeUnsafe(favoritedAt),
    input: {
      prompt: 'A favorite composition',
    },
    kind: 'single',
    requestId: RequestIdSchema.make(requestId),
    resolution: '2k',
    status: 'Ready',
  });
};

/**
 * Renders the favorites page at the given position as the server seeded it, removed when the test finishes.
 */
const renderFavorites = (page: typeof GalleryPageSchema.Type, position: typeof GalleryPositionSchema.Type = {}) => {
  const view = render(
    createElement(Gallery, {
      hydration: favoritesQuery.seed(position, page),
      query: {
        ...position,
        filter: 'favorites',
      },
    }),
  );

  onTestFinished(view.cleanup);

  return view;
};

/**
 * The value of an attribute on every element matching a selector.
 */
const attributesOf = (view: RenderResult, selector: string, name: string) => {
  return Array.map(Array.fromIterable(view.$$(selector)), (element) => {
    return element.getAttribute(name);
  });
};

describe('Gallery favorites page', () => {
  it('labels its favorites and shows each with its star pressed', () => {
    const page = {
      generations: [favorite('later', '2026-11-20'), favorite('earlier', '2026-11-19')],
      nextCursor: Option.none(),
    };

    const view = renderFavorites(page);

    assert.include(view.$(`.${toolbar.toolbar}`)?.textContent, 'FAVORITES');
    assert.deepStrictEqual(attributesOf(view, `.${toggle.toggle}`, 'aria-pressed'), ['true', 'true']);
  });

  it('keeps the favorites filter in its paging links', () => {
    const page = {
      generations: [favorite('job', '2026-11-20')],
      nextCursor: Option.some(ListingCursorSchema.make('next')),
    };

    const view = renderFavorites(page, {
      cursor: ListingCursorSchema.make('start'),
    });

    assert.deepStrictEqual(attributesOf(view, `.${pagination.pagination} a`, 'href'), ['/generations?filter=favorites', '/generations?cursor=next&filter=favorites']);
  });

  it('invites a first favorite when nothing is starred', () => {
    const view = renderFavorites({
      generations: [],
      nextCursor: Option.none(),
    });

    assert.strictEqual(view.$('#empty-state h2')?.textContent, 'No favorites yet.');
  });
});
