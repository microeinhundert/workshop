// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { LibraryFilterSwitch } from '#src/features/results/ui/library-filter-switch/library-filter-switch.ts';
import type { LibraryFilter } from '#src/shared/model/library-filter.ts';
import { libraryPageHref } from '#src/shared/ui/listing-pages.ts';

/**
 * Renders the switch while the library shows `filter`; succeeds with its choices, as their text, address and whether
 * they are the current page.
 */
const renderedChoices = Effect.fn('renderedChoices')(function* (filter: LibraryFilter) {
  const view = yield* renderedView((h) => {
    return LibraryFilterSwitch(h, {
      props: {
        filter,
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
      const choices = yield* renderedChoices(undefined);

      assert.deepStrictEqual(choices, [
        ['All', libraryPageHref(undefined), 'page'],
        ['Favorites', libraryPageHref('favorites'), null],
      ]);
    });
  });

  it.effect('marks Favorites as the current page of the favorites', () => {
    return Effect.gen(function* () {
      const choices = yield* renderedChoices('favorites');

      assert.deepStrictEqual(choices, [
        ['All', libraryPageHref(undefined), null],
        ['Favorites', libraryPageHref('favorites'), 'page'],
      ]);
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return LibraryFilterSwitch(h, {
          props: {
            filter: 'favorites',
          },
        });
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
