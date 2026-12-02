// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { SheetDetails } from '#src/shared/ui/sheet-details/sheet-details.ts';

import styles from '#src/shared/ui/sheet-details/sheet-details.module.css';

/**
 * Renders the details' column with two blocks.
 */
const renderedDetails = renderedView((h) => {
  return SheetDetails(h).children(h.p.children('First'), h.p.children('Second'));
});

layer(TestHost.layer())('SheetDetails view', (it) => {
  it.effect('holds the caller’s blocks in the column of the details', () => {
    return Effect.gen(function* () {
      const view = yield* renderedDetails;
      const details = view.querySelector('div');

      assert.deepStrictEqual([details?.className, details?.children.length], [styles.details, 2]);
    });
  });
});
