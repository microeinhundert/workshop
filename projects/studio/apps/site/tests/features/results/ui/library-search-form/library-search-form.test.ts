// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedSendingView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect, Predicate } from 'effect';

import { LibrarySearchForm } from '#src/features/results/ui/library-search-form/library-search-form.ts';
import type { LibraryFilter } from '#src/shared/model/library-filter.ts';
import { LibrarySearchSchema } from '#src/shared/model/library-search.ts';

/**
 * Renders the search while the library shows `filter` narrowed by the given search words, if any.
 */
const renderedSearch = (filter: LibraryFilter, search?: string) => {
  return renderedSendingView((h, sent) => {
    return LibrarySearchForm(h, {
      onSubmit: () => {
        return sent('search');
      },
      props: {
        filter,
        search: Predicate.isUndefined(search) ? undefined : LibrarySearchSchema.make(search),
      },
    });
  });
};

layer(TestHost.layer())('Library search form', (it) => {
  it.effect('is a search form that asks the library page, by GET, for the prompts holding the words in its field', () => {
    return Effect.gen(function* () {
      const view = yield* renderedSearch(undefined, 'red coat');

      const form = view.querySelector('form[role="search"]');
      const field = view.querySelector('input[name="search"]');
      const label = view.querySelector('label[for]');

      assert.deepStrictEqual([form?.getAttribute('action'), form?.getAttribute('method'), field?.getAttribute('type'), label?.textContent, field?.getAttribute('maxlength')], ['/library', 'get', 'search', 'Search prompts', '100']);
    });
  });

  it.effect('shows the words of the search the library is narrowed by', () => {
    return Effect.gen(function* () {
      const view = yield* renderedSearch(undefined, 'red coat');

      assert.strictEqual(view.querySelector('input[name="search"]')?.getAttribute('value'), 'red coat');
    });
  });

  it.effect('keeps the favorites filter in the form, so a submit without JavaScript searches the favorites', () => {
    return Effect.gen(function* () {
      const view = yield* renderedSearch('favorites');

      assert.strictEqual(view.querySelector('input[type="hidden"][name="filter"]')?.getAttribute('value'), 'favorites');
    });
  });

  it.effect('sends no filter field while the library shows every image', () => {
    return Effect.gen(function* () {
      const view = yield* renderedSearch(undefined);

      assert.isNull(view.querySelector('input[name="filter"]'));
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedSearch('favorites', 'red coat');

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
