// @vitest-environment happy-dom

import { Component } from '@effect/ui';
import { HtmlPlay } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { inertHtmlHost } from '@microeinhundert/test-kit/views';
import { Array, Effect, Function, Layer, Predicate } from 'effect';

import { ERASE_BLOCKED_REASON } from '#src/features/connections/model/erasure-copy.ts';
import { DataErasureMessage } from '#src/features/connections/ui/data-erasure/data-erasure-messages.ts';
import { DataErasureNoDeps, EraseAll } from '#src/features/connections/ui/data-erasure/data-erasure.ts';

/**
 * The erasure whose command never ends, so it stays running once confirmed.
 */
const erasureNeverEnding = DataErasureNoDeps.pipe(Component.provide(EraseAll.toLayer(Effect.never.pipe(Function.constant, Effect.succeed))));

/**
 * The confirm choice of the erasure dialog.
 */
const CONFIRM = Locator.attr('id', 'confirm');

/**
 * The alert of the erasure dialog.
 */
const ALERT = Locator.attr('role', 'alert');

layer(Layer.provideMerge(inertHtmlHost, TestHost.layer()))('Data erasure play', (it) => {
  it.effect('turns the confirm choice off and says why when a key change starts while the dialog is open, and erases nothing', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(erasureNeverEnding, {
        isBlocked: false,
      });

      yield* play.click(Locator.attr('id', 'erase-all'));
      yield* play.expect(CONFIRM).toBeDisabled(false);
      play.root.setProps({
        isBlocked: true,
      });
      play.root.send(DataErasureMessage.ClickedConfirmErase());

      yield* play.expect(CONFIRM).toBeDisabled();
      yield* play.expect(ALERT).toHaveText(ERASE_BLOCKED_REASON);
      assert.isFalse(
        Array.some(play.root.log(), (entry) => {
          return Predicate.isTagged(entry, 'CommandStarted');
        }),
      );
    });
  });
});
