// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { Cause, Effect, Exit } from 'effect';

import { renderedSendingView, renderedView } from '#src/features/views/lib/rendered-view.ts';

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

      assert.isTrue(Exit.isFailure(exit) && Cause.hasDies(exit.cause));
      assert.include(Exit.isFailure(exit) ? Cause.pretty(exit.cause) : '', 'the view exploded');
    });
  });

  it.effect('renders a view that sends messages, with the list of the messages it was sent', () => {
    return Effect.gen(function* () {
      const container = yield* renderedSendingView((h, sent) => {
        return h.button
          .attr('id', 'sending')
          .on('click', () => {
            return sent('go');
          })
          .children('Hello');
      });

      assert.strictEqual(container.querySelector('#sending')?.textContent, 'Hello');
      assert.strictEqual(container.querySelector('[data-testid="sent"]')?.textContent, '');
    });
  });

  it.effect('fails with the message of a sending view that throws', () => {
    return Effect.gen(function* () {
      const exit = yield* Effect.exit(
        renderedSendingView(() => {
          throw new Error('the sending view exploded');
        }),
      );

      assert.isTrue(Exit.isFailure(exit) && Cause.hasDies(exit.cause));
      assert.include(Exit.isFailure(exit) ? Cause.pretty(exit.cause) : '', 'the sending view exploded');
    });
  });
});
