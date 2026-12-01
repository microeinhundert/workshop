// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@studio/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { Badge, type BadgeTone } from '#src/shared/ui/badge/badge.ts';

import styles from '#src/shared/ui/badge/badge.module.css';

/**
 * Renders a badge of the tone with a glyph of the class `glyph`.
 */
const renderedBadge = (tone: BadgeTone) => {
  return renderedView((h) => {
    return Badge(h, {
      icon: h.svg.class('glyph'),
      props: {
        label: 'Commons +1',
        tone,
      },
    });
  });
};

layer(TestHost.layer())('Badge view', (it) => {
  it.effect('is a plain span of the field tone that holds its glyph, hidden from assistive technology, before its words', () => {
    return Effect.gen(function* () {
      const view = yield* renderedBadge('field');
      const badge = view.querySelector('span');

      assert.strictEqual(badge?.className, `${styles.badge} ${styles.field}`);
      assert.strictEqual(badge?.textContent, 'Commons +1');
      assert.strictEqual(view.querySelector(`.${styles.icon}`)?.getAttribute('aria-hidden'), 'true');
      assert.isNotNull(view.querySelector(`.${styles.icon} .glyph`));
      assert.strictEqual(view.querySelector(`.${styles.label}`)?.textContent, 'Commons +1');
    });
  });

  it.effect('takes the glass tone over a photograph', () => {
    return Effect.gen(function* () {
      const view = yield* renderedBadge('glass');

      assert.strictEqual(view.querySelector('span')?.className, `${styles.badge} ${styles.glass}`);
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedBadge('field');
      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
