// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { SheetHead } from '#src/shared/ui/sheet-head/sheet-head.ts';

/**
 * Renders the head of a sheet titled Details over the line PNG · 1024 × 768 px.
 */
const renderedHead = renderedView((h) => {
  return SheetHead(h, {
    props: 'Details',
    view: ['PNG · 1024 × 768 px'],
  });
});

layer(TestHost.layer())('SheetHead view', (it) => {
  it.effect('puts the title over the subtitle', () => {
    return Effect.gen(function* () {
      const view = yield* renderedHead;

      assert.deepStrictEqual([view.querySelector('h2')?.textContent, view.querySelector('p')?.textContent], ['Details', 'PNG · 1024 × 768 px']);
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedHead;
      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
