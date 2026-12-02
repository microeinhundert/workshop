// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Array, Effect } from 'effect';

import { FactTile } from '#src/shared/ui/fact-tile/fact-tile.ts';
import { FactTiles, FactTilesIdSchema } from '#src/shared/ui/fact-tiles/fact-tiles.ts';

/**
 * Renders a section of two facts titled About the file.
 */
const renderedFacts = renderedView((h) => {
  return FactTiles(h, {
    props: {
      id: FactTilesIdSchema.make('facts-title'),
      title: 'About the file',
    },
    view: [
      FactTile(h, {
        props: 'Format',
        view: ['PNG'],
      }),
      FactTile(h, {
        props: 'File size',
        view: ['78 KB'],
      }),
    ],
  });
});

/**
 * The texts of the elements the selector finds in the view.
 */
const textsOf = (view: Element, selector: string) => {
  return Array.map([...view.querySelectorAll(selector)], (element) => {
    return element.textContent;
  });
};

layer(TestHost.layer())('FactTiles view', (it) => {
  it.effect('names its section by its title and lists each fact as a name over its value', () => {
    return Effect.gen(function* () {
      const view = yield* renderedFacts;
      const title = view.querySelector('h2');

      assert.deepStrictEqual(
        [view.querySelector('section')?.getAttribute('aria-labelledby'), title?.id, title?.textContent, textsOf(view, 'dt'), textsOf(view, 'dd')],
        ['facts-title', 'facts-title', 'About the file', ['Format', 'File size'], ['PNG', '78 KB']],
      );
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedFacts;
      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
