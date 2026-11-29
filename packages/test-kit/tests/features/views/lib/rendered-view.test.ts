// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { renderedView } from '#src/features/views/lib/rendered-view.ts';

layer(TestHost.layer())('Rendered views', (it) => {
  it.effect('renders a stateless view into the element it returns', () => {
    return Effect.gen(function* () {
      const container = yield* renderedView((h) => {
        return h.p.attr('id', 'rendered').children('Hello');
      });

      assert.strictEqual(container.querySelector('#rendered')?.textContent, 'Hello');
    });
  });
});
