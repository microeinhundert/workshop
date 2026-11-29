// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { Cause, Effect, Exit } from 'effect';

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

  it.effect('fails with the message of a view that throws', () => {
    return Effect.gen(function* () {
      const exit = yield* Effect.exit(
        renderedView(() => {
          throw new Error('the view exploded');
        }),
      );

      assert.isTrue(Exit.isFailure(exit));
      assert.include(Exit.isFailure(exit) ? Cause.pretty(exit.cause) : '', 'the view exploded');
    });
  });
});
