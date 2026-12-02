// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Array, Effect } from 'effect';

import { ActionPill, ActionPillButton } from '#src/shared/ui/action-pill/action-pill.ts';

import styles from '#src/shared/ui/action-pill/action-pill.module.css';

/**
 * Renders a pill of a plain control and one that destroys something.
 */
const renderedPill = renderedView((h) => {
  return ActionPill(h, {
    view: [
      ActionPillButton(h, {
        props: {
          label: 'Details',
        },
      }).children('i'),
      ActionPillButton(h, {
        props: {
          label: 'Delete',
          tone: 'danger',
        },
      }).children('t'),
    ],
  });
});

/**
 * What the examples read of a button: its name, its type and whether it has the danger look.
 */
const lookOf = (button: Element) => {
  return [button.getAttribute('aria-label'), button.getAttribute('type'), button.classList.contains(styles.danger)];
};

layer(TestHost.layer())('ActionPill view', (it) => {
  it.effect('holds its controls as buttons named by their labels, the one that destroys something with the danger look', () => {
    return Effect.gen(function* () {
      const view = yield* renderedPill;

      assert.deepStrictEqual(Array.map([...view.querySelectorAll('button')], lookOf), [
        ['Details', 'button', false],
        ['Delete', 'button', true],
      ]);
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedPill;
      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
