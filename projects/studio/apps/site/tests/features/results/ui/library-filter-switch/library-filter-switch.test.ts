// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { LibraryFilterSwitch } from '#src/features/results/ui/library-filter-switch/library-filter-switch.ts';
import type { LibraryQuery } from '#src/shared/model/library-query.ts';
import { LibrarySearchSchema } from '#src/shared/model/library-search.ts';
import { libraryPageHref } from '#src/shared/ui/listing-pages.ts';

/**
 * Renders the switch while the library shows `filter`; succeeds with its choices, as their text, address and whether
 * they are the current page.
 */
const renderedChoices = Effect.fn('renderedChoices')(function* (query: LibraryQuery) {
  const view = yield* renderedView((h) => {
    return LibraryFilterSwitch(h, {
      props: {
        query,
      },
    });
  });

  return Array.from(view.querySelectorAll('nav[aria-label="Show"] > a'), (choice) => {
    return [choice.textContent, choice.getAttribute('href'), choice.getAttribute('aria-current')];
  });
});

layer(TestHost.layer())('Library filter switch', (it) => {
  it.effect('marks All as the current page of the whole library', () => {
    return Effect.gen(function* () {
      const choices = yield* renderedChoices({});

      assert.deepStrictEqual(choices, [
        ['All', libraryPageHref({}), 'page'],
        [
          'Favorites',
          libraryPageHref({
            filter: 'favorites',
          }),
          null,
        ],
      ]);
    });
  });

  it.effect('marks Favorites as the current page of the favorites', () => {
    return Effect.gen(function* () {
      const choices = yield* renderedChoices({
        filter: 'favorites',
      });

      assert.deepStrictEqual(choices, [
        ['All', libraryPageHref({}), null],
        [
          'Favorites',
          libraryPageHref({
            filter: 'favorites',
          }),
          'page',
        ],
      ]);
    });
  });

  it.effect('keeps the words of the search in the address of each choice', () => {
    return Effect.gen(function* () {
      const search = LibrarySearchSchema.make('red coat');

      const choices = yield* renderedChoices({
        search,
      });

      assert.deepStrictEqual(choices, [
        [
          'All',
          libraryPageHref({
            search,
          }),
          'page',
        ],
        [
          'Favorites',
          libraryPageHref({
            filter: 'favorites',
            search,
          }),
          null,
        ],
      ]);
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return LibraryFilterSwitch(h, {
          props: {
            query: {
              filter: 'favorites',
            },
          },
        });
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
