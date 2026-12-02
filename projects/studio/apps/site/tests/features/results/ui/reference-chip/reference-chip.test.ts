// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { ReferenceChip } from '#src/features/results/ui/reference-chip/reference-chip.ts';
import { OUTFIT_REFERENCE } from '#tests/helpers/result-references.ts';

/**
 * The chip of the outfit reference.
 */
const renderedChip = () => {
  return renderedView((h) => {
    return h.p.children(
      ReferenceChip(h, {
        props: {
          key: 'prompt-0',
          reference: OUTFIT_REFERENCE,
        },
      }),
    );
  });
};

layer(TestHost.layer())('Reference chip', (it) => {
  it.effect('draws the reference it cites as its label, titled with its tag', () => {
    return Effect.gen(function* () {
      const view = yield* renderedChip();

      const chip = view.querySelector<HTMLElement>('[data-tag]');

      assert.strictEqual(chip?.textContent, 'outfit');
      assert.strictEqual(chip?.getAttribute('title'), OUTFIT_REFERENCE.tag);
      assert.strictEqual(chip?.dataset.tag, OUTFIT_REFERENCE.tag);
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedChip();

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
