// @vitest-environment happy-dom
import { assert, describe, it, onTestFinished } from '@effect/vitest';
import { Array, DateTime, Option } from 'effect';
import { createElement } from 'remix/component';
import { render, type RenderResult } from 'remix/component/test';

import type { ListingStart } from '#src/features/generations/model/listing-start.ts';
import { type ListingPage, SingleCardSchema } from '#src/features/generations/model/listing-views.ts';
import { Library } from '#src/features/results/ui/library/library.tsx';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';
import { favoritesQuery } from '#src/shared/rpc/client/studio-queries.ts';

import pagination from '#src/features/generations/ui/listing-pagination/listing-pagination.module.css';
import tile from '#src/features/results/ui/image-tile/image-tile.module.css';

/**
 * A favorite image, marked on the given day.
 */
const favorite = (requestId: string, favoritedAt: string) => {
  return SingleCardSchema.make({
    created: DateTime.makeUnsafe('2026-11-01'),
    draftId: DraftIdSchema.make('draft'),
    favoritedAt: DateTime.makeUnsafe(favoritedAt),
    imageUrl: `/image/draft/${requestId}`,
    input: {
      prompt: 'A favorite composition',
    },
    kind: 'single',
    requestId: RequestIdSchema.make(requestId),
    resolution: '2k',
    status: 'Ready',
    viewUrl: `/results/draft/${requestId}`,
  });
};

/**
 * Renders the favorites page at the given start as the server seeded it, removed when the test finishes.
 */
const renderFavorites = (page: ListingPage, start: ListingStart = {}) => {
  const view = render(
    createElement(Library, {
      hydration: favoritesQuery.seed(start, page),
      query: {
        ...start,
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

describe('Library favorites page', () => {
  it('names the favorites, marks the favorites switch as current and stars every tile', () => {
    const view = renderFavorites({
      generations: [favorite('later', '2026-11-20'), favorite('earlier', '2026-11-19')],
      nextCursor: Option.none(),
    });

    assert.strictEqual(view.$('h1')?.textContent, 'Favorites');
    assert.deepStrictEqual(attributesOf(view, 'nav[aria-label="Show"] a[aria-current="page"]', 'href'), ['/library?filter=favorites']);
    assert.lengthOf(view.$$(`.${tile.star}`), 2);
  });

  it('keeps the favorites filter in its paging links', () => {
    const view = renderFavorites(
      {
        generations: [favorite('job', '2026-11-20')],
        nextCursor: Option.some(ListingCursorSchema.make('next')),
      },
      {
        cursor: ListingCursorSchema.make('start'),
      },
    );

    assert.deepStrictEqual(attributesOf(view, `.${pagination.pagination} a`, 'href'), ['/library?filter=favorites', '/library?cursor=next&filter=favorites']);
  });

  it('invites a first favorite when nothing is starred, with a link back to every image', () => {
    const view = renderFavorites({
      generations: [],
      nextCursor: Option.none(),
    });

    assert.strictEqual(view.$('#empty-state h2')?.textContent, 'No favorites yet');
    assert.strictEqual(view.$('#empty-state a')?.getAttribute('href'), '/library');
  });
});
