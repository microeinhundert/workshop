// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Array, Effect } from 'effect';

import { SheetActions } from '#src/shared/ui/sheet-actions/sheet-actions.ts';

import styles from '#src/shared/ui/sheet-actions/sheet-actions.module.css';

/**
 * Renders a row of a primary and a secondary action.
 */
const renderedActions = renderedView((h) => {
  return SheetActions(h, {
    primary: h.button.children('Download'),
    secondary: h.button.children('Repeat'),
  });
});

layer(TestHost.layer())('SheetActions view', (it) => {
  it.effect('holds its actions in one row', () => {
    return Effect.gen(function* () {
      const view = yield* renderedActions;
      const row = view.querySelector(`.${styles.actions}`);

      assert.deepStrictEqual(
        Array.map([...(row?.children ?? [])], (action) => {
          return action.textContent;
        }),
        ['Download', 'Repeat'],
      );
    });
  });
});
