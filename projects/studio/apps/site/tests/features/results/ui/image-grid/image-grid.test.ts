// @vitest-environment happy-dom

import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { Array, Effect } from 'effect';

import { GridHost } from '#tests/helpers/image-grid-fixtures.ts';

import styles from '#src/features/results/ui/image-grid/image-grid.module.css';
import grids from '#src/shared/ui/tile-grid/tile-grid.module.css';

/**
 * Renders the grid on the server and hydrates it; succeeds with its sections, as their headings and tile counts.
 */
const renderedSections = Effect.fn('renderedSections')(function* (byDay: boolean) {
  const { container } = yield* ssr(GridHost, {
    byDay,
    listing: 'few',
  });

  return Array.map(Array.fromIterable(container.querySelectorAll(`.${styles.sections} > .${styles.section}`)), (section) => {
    return [section.querySelector(`.${styles.label}`)?.textContent ?? null, section.querySelectorAll(`.${grids.images} > [role="listitem"] > a`).length];
  });
});

layer(TestHost.layer())('Image grid', (it) => {
  it.effect('sections the images by day under the day as a heading', () => {
    return Effect.gen(function* () {
      const sections = yield* renderedSections(true);

      assert.deepStrictEqual(sections, [
        ['Nov 18, 2026', 2],
        ['Nov 15, 2026', 1],
      ]);
    });
  });

  it.effect('draws every image in one unlabelled section otherwise', () => {
    return Effect.gen(function* () {
      const sections = yield* renderedSections(false);

      assert.deepStrictEqual(sections, [[null, 3]]);
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const { container } = yield* ssr(GridHost, {
        byDay: true,
        listing: 'few',
      });

      const violations = yield* accessibilityViolations(container);

      assert.deepStrictEqual(violations, []);
    });
  });
});
