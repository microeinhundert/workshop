// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect, Option } from 'effect';

import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';
import type { ListingStart } from '#src/shared/model/listing-start.ts';
import { groupsPageHref } from '#src/shared/ui/listing-pages.ts';
import { ListingPagination } from '#src/shared/ui/listing-pagination/listing-pagination.ts';

import styles from '#src/shared/ui/listing-pagination/listing-pagination.module.css';

/**
 * The cursor of the page after the shown one.
 */
const OLDER = ListingCursorSchema.make('older');

/**
 * The cursor of the page before the shown one.
 */
const NEWER = ListingCursorSchema.make('newer');

/**
 * A page that starts after the newest groups.
 */
const LATER: ListingStart = {
  cursor: ListingCursorSchema.make('later'),
};

/**
 * The groups pagination for a page starting at `start` and followed by `next`, as its links' text and addresses.
 */
const renderedLinks = Effect.fn('renderedLinks')(function* (start: ListingStart, next: Option.Option<typeof OLDER>, previous: Option.Option<typeof NEWER> = Option.none()) {
  const view = yield* renderedView((h) => {
    return ListingPagination(h, {
      props: {
        hrefAfter: groupsPageHref,
        next,
        previous,
        start,
      },
    });
  });

  return Array.from(view.querySelectorAll(`.${styles.pagination} > a`), (link) => {
    return [link.id, link.textContent, link.getAttribute('href')];
  });
});

layer(TestHost.layer())('Listing pagination', (it) => {
  it.effect('links on to older entries from the newest page when more follow', () => {
    return Effect.gen(function* () {
      const links = yield* renderedLinks({}, Option.some(OLDER));

      assert.deepStrictEqual(links, [['more', 'Older', groupsPageHref(OLDER)]]);
    });
  });

  it.effect('links back to the newest entries from a later page', () => {
    return Effect.gen(function* () {
      const links = yield* renderedLinks(LATER, Option.some(OLDER));

      assert.deepStrictEqual(links, [
        ['', 'Newest', groupsPageHref()],
        ['more', 'Older', groupsPageHref(OLDER)],
      ]);
    });
  });

  it.effect('links back to newer entries as well as to the newest, and on to older ones, from a middle page', () => {
    return Effect.gen(function* () {
      const links = yield* renderedLinks(LATER, Option.some(OLDER), Option.some(NEWER));

      assert.deepStrictEqual(links, [
        ['', 'Newest', groupsPageHref()],
        ['', 'Newer', groupsPageHref(NEWER)],
        ['more', 'Older', groupsPageHref(OLDER)],
      ]);
    });
  });

  it.effect('draws no link on the only page', () => {
    return Effect.gen(function* () {
      const links = yield* renderedLinks({}, Option.none());

      assert.deepStrictEqual(links, []);
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return ListingPagination(h, {
          props: {
            hrefAfter: groupsPageHref,
            next: Option.some(OLDER),
            previous: Option.some(NEWER),
            start: LATER,
          },
        });
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
