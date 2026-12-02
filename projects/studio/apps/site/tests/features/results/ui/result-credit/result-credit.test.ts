// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { ResultCredit } from '#src/features/results/ui/result-credit/result-credit.ts';
import type { SceneCredit } from '#src/shared/model/scene-credit.ts';

/**
 * The credit of a scene that asks no share-alike.
 */
const PLAIN: SceneCredit = {
  attribution: 'Ada Example / Wikimedia Commons',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:Photo_1.jpg',
};

/**
 * The credit of a share-alike scene, which carries the warning.
 */
const SHARE_ALIKE: SceneCredit = {
  ...PLAIN,
  warning: 'The composite carries share-alike obligations.',
};

/**
 * The credit section drawn for the given credit.
 */
const renderedCredit = (credit: SceneCredit | undefined) => {
  return renderedView((h) => {
    return h.div.children(
      ...ResultCredit(h, {
        props: credit,
      }),
    );
  });
};

layer(TestHost.layer())('Result credit', (it) => {
  it.effect('shows the credit line beside a link to the photograph’s page', () => {
    return Effect.gen(function* () {
      const view = yield* renderedCredit(PLAIN);

      assert.strictEqual(view.querySelector('#scene-attribution')?.textContent, PLAIN.attribution);
      assert.strictEqual(view.querySelector('#scene-source')?.getAttribute('href'), PLAIN.sourceUrl);
      assert.isNull(view.querySelector('#scene-warning'));
    });
  });

  it.effect('warns that the composite carries share-alike obligations when the scene is share-alike', () => {
    return Effect.gen(function* () {
      const view = yield* renderedCredit(SHARE_ALIKE);

      assert.strictEqual(view.querySelector('#scene-warning')?.textContent, SHARE_ALIKE.warning);
    });
  });

  it.effect('shows nothing for a scene that came from no snapshot', () => {
    return Effect.gen(function* () {
      const view = yield* renderedCredit(undefined);

      assert.isNull(view.querySelector('#result-credit-title'));
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedCredit(SHARE_ALIKE);

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
