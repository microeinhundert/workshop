// @vitest-environment happy-dom

import { HtmlPlay } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { layer } from '@effect/vitest';
import { Effect } from 'effect';

import { rowFor } from '#tests/helpers/disconnect-row-fixtures.ts';

layer(TestHost.layer())('Disconnect row play', (it) => {
  it.effect('sends its submit with JavaScript', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(rowFor(false), {});

      yield* play.submit(Locator.tag('form'));

      yield* play.expect(Locator.testId('sent')).toHaveText('disconnect');
    });
  });
});
