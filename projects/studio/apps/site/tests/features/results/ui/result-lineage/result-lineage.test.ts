// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Array, Effect } from 'effect';

import type { LineageLinkSchema } from '#src/features/results/model/result-views.ts';
import { ResultLineage } from '#src/features/results/ui/result-lineage/result-lineage.ts';

/**
 * The links to the images `lineage` relates.
 */
const renderedLineage = (lineage: readonly (typeof LineageLinkSchema.Type)[]) => {
  return renderedView((h) => {
    return h.div.children(
      ...ResultLineage(h, {
        props: lineage,
      }),
    );
  });
};

/**
 * An image edited from another and kept in a group.
 */
const LINEAGE: readonly (typeof LineageLinkSchema.Type)[] = [
  {
    relation: 'parent',
    url: '/results/draft/parent',
  },
  {
    relation: 'group',
    url: '/groups/draft',
  },
];

layer(TestHost.layer())('Result lineage', (it) => {
  it.effect('links to each related image by its relation', () => {
    return Effect.gen(function* () {
      const view = yield* renderedLineage(LINEAGE);

      const links = Array.map(Array.fromIterable(view.querySelectorAll('nav[aria-label="Related images"] a')), (link) => {
        return [link.id, link.getAttribute('href'), link.textContent];
      });

      assert.deepStrictEqual(links, [
        ['lineage-parent', '/results/draft/parent', 'Open the image it was edited from→'],
        ['lineage-group', '/groups/draft', 'Open its group→'],
      ]);
    });
  });

  it.effect('draws nothing for an image without relations', () => {
    return Effect.gen(function* () {
      const view = yield* renderedLineage([]);

      assert.isNull(view.querySelector('nav'));
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedLineage(LINEAGE);

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
