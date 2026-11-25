// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { renderForTest } from '@studio/test-kit/component-views.ts';
import { Array, Option } from 'effect';
import { createElement } from 'remix/component';
import type { RenderResult } from 'remix/component/test';

import type { ListingStart } from '#src/features/generations/model/listing-start.ts';
import type { ListingPage } from '#src/features/generations/model/listing-views.ts';
import { Groups } from '#src/features/generations/ui/groups/groups.tsx';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';
import { groupsQuery } from '#src/shared/rpc/client/studio-queries.ts';
import { groupCard } from '#tests/helpers/listing-cards.ts';

/**
 * Renders the groups page at the given start as the server seeded it, removed when the test finishes.
 */
const renderGroups = (page: ListingPage, start: ListingStart = {}) => {
  const view = renderForTest(
    createElement(Groups, {
      hydration: groupsQuery.seed(start, page),
      start,
    }),
  );

  return view;
};

/**
 * The accessible name and address of every folder.
 */
const folders = (view: RenderResult) => {
  return Array.map(Array.fromIterable(view.$$('main a[aria-label]')), (folder) => {
    return [folder.getAttribute('aria-label'), folder.getAttribute('href')];
  });
};

describe('Groups page', () => {
  it('shows a folder per group, named by its images and its day or progress, opening the group', () => {
    const view = renderGroups({
      generations: [groupCard('finished'), groupCard('running', 1)],
      nextCursor: Option.none(),
    });

    assert.deepStrictEqual(folders(view), [
      ['Group of 4 images, Nov 18, 2026', '/groups/draft/finished'],
      ['Group of 4 images, 1 of 4 ready', '/groups/draft/running'],
    ]);
  });

  it('names the page, counts its groups and links to older ones through its cursor', () => {
    const view = renderGroups({
      generations: [groupCard('group')],
      nextCursor: Option.some(ListingCursorSchema.make('next')),
    });

    assert.strictEqual(view.$('h1')?.textContent, 'Groups');
    assert.include(view.$('header')?.textContent, '1 group · more below');
    assert.strictEqual(view.$('#more')?.getAttribute('href'), '/groups?cursor=next');
  });

  it('explains groups while there are none, with a link to the library', () => {
    const view = renderGroups({
      generations: [],
      nextCursor: Option.none(),
    });

    assert.strictEqual(view.$('#empty-state h2')?.textContent, 'No groups yet');
    assert.strictEqual(view.$('#empty-state a')?.getAttribute('href'), '/library');
  });
});
