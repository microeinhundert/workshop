// @vitest-environment happy-dom

import { HtmlPlay } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { layer } from '@effect/vitest';
import { Effect } from 'effect';

import { formFor, IDLE } from '#tests/helpers/connection-key-form-fixtures.ts';

layer(TestHost.layer())('Connection key form play', (it) => {
  it.effect('sends its submit with JavaScript', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(formFor(IDLE), {});

      yield* play.submit(Locator.tag('form'));

      yield* play.expect(Locator.testId('sent')).toHaveText('connect');
    });
  });
});
