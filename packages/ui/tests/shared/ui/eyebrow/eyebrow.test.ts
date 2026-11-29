// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@studio/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { Eyebrow } from '#src/shared/ui/eyebrow/eyebrow.ts';

layer(TestHost.layer())('Eyebrow view', (it) => {
  it.effect('introduces a heading with its line of text, placed by its class', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return Eyebrow(h).class('placed').children('Library');
      });

      const line = view.querySelector('p');

      assert.strictEqual(line?.textContent, 'Library');
      assert.match(line?.className ?? '', /^eyebrow_\w+ placed$/u);
    });
  });

  it.effect('uses the smaller size at every width when compact', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return Eyebrow(h, {
          props: {
            isCompact: true,
          },
        }).children('Library');
      });

      assert.match(view.querySelector('p')?.className ?? '', /^eyebrow_\w+ compact_\w+$/u);
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return Eyebrow(h).children('Library');
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
