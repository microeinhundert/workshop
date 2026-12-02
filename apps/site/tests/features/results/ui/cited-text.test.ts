// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Array, Effect } from 'effect';

import { CitedText } from '#src/features/results/ui/cited-text.ts';
import { CITING_RESULT } from '#tests/helpers/citing-result.ts';

/**
 * The prompt of {@link CITING_RESULT} as cited text, in the scope `scope`.
 */
const renderedText = (scope: string | undefined) => {
  return renderedView((h) => {
    return h.p.children(
      CitedText(h, {
        props: {
          details: CITING_RESULT,
          place: 'prompt',
          scope,
          text: CITING_RESULT.prompt.text,
        },
      }),
    );
  });
};

layer(TestHost.layer())('Cited text', (it) => {
  it.effect('draws each cited reference as its chip and each cited layout row as a chip that links to the row', () => {
    return Effect.gen(function* () {
      const view = yield* renderedText(undefined);

      assert.strictEqual(view.textContent, 'Edit Scene so Person wears outfit. Place 1jacket_1 on <hair_1>.');
      assert.deepStrictEqual(
        Array.map(Array.fromIterable(view.querySelectorAll('[data-tag]')), (chip) => {
          return chip.textContent;
        }),
        ['Scene', 'Person', 'outfit'],
      );
      assert.strictEqual(view.querySelector('[data-box="jacket_1"]')?.getAttribute('href'), '#layout-jacket_1');
    });
  });

  it.effect('links a row chip into the layout section of its scope', () => {
    return Effect.gen(function* () {
      const view = yield* renderedText('image-2');

      assert.strictEqual(view.querySelector('[data-box="jacket_1"]')?.getAttribute('href'), '#image-2-layout-jacket_1');
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedText(undefined);

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
