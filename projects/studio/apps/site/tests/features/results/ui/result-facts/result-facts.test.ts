// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Array, Effect, Option } from 'effect';

import { ResultFacts } from '#src/features/results/ui/result-facts/result-facts.ts';

/**
 * The facts about a 2 MB PNG of 1024 by 1024 pixels, drawn as their stand-in when `isPlaceholder`.
 */
const renderedFacts = (isPlaceholder: boolean) => {
  return renderedView((h) => {
    return ResultFacts(h, {
      props: {
        dimensions: '1024 × 1024',
        format: 'PNG',
        isPlaceholder,
        size: '2 MB',
      },
    });
  });
};

layer(TestHost.layer())('Result facts', (it) => {
  it.effect('lists the model, format, dimensions and size of the file under its title', () => {
    return Effect.gen(function* () {
      const view = yield* renderedFacts(false);

      const terms = Array.map(Array.fromIterable(view.querySelectorAll('dt')), (term) => {
        return term.textContent;
      });

      const values = Array.map(Array.fromIterable(view.querySelectorAll('dd')), (value) => {
        return value.textContent;
      });

      assert.strictEqual(view.querySelector('#result-facts-title')?.textContent, 'About the file');
      assert.deepStrictEqual(terms, ['Model', 'Format', 'Dimensions', 'File size']);
      assert.deepStrictEqual(Array.drop(values, 1), ['PNG', '1024 × 1024', '2 MB']);
      assert.deepStrictEqual(Array.head(values), Option.some('BFL FLUX 3.1 Image'));
    });
  });

  it.effect('shimmers its values while they load', () => {
    return Effect.gen(function* () {
      const view = yield* renderedFacts(true);

      assert.lengthOf(view.querySelectorAll('dd [data-placeholder]'), 3);
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedFacts(false);

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
