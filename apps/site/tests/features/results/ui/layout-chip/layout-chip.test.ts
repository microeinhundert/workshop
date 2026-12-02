// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Array, Effect } from 'effect';

import { numberedRows } from '#src/features/results/model/layout-marks.ts';
import { LayoutChip } from '#src/features/results/ui/layout-chip/layout-chip.ts';
import { OUTFIT_ROW } from '#tests/helpers/citing-result.ts';

/**
 * The chip of {@link OUTFIT_ROW}, numbered as the first row, in the scope `scope`.
 */
const renderedChip = (scope: string | undefined) => {
  return renderedView((h) => {
    return h.p.children(
      ...Array.map(numberedRows([OUTFIT_ROW]), (numbered) => {
        return LayoutChip(h, {
          props: {
            numbered,
            scope,
          },
        });
      }),
    );
  });
};

layer(TestHost.layer())('Layout chip', (it) => {
  it.effect('numbers the row it cites and links to it in the layout section of its scope', () => {
    return Effect.gen(function* () {
      const unscoped = yield* renderedChip(undefined);
      const scoped = yield* renderedChip('image-2');

      const chip = unscoped.querySelector('a[data-box="jacket_1"]');

      assert.strictEqual(chip?.textContent, '1jacket_1');
      assert.strictEqual(chip?.getAttribute('href'), '#layout-jacket_1');
      assert.strictEqual(scoped.querySelector('a')?.getAttribute('href'), '#image-2-layout-jacket_1');
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedChip(undefined);

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
