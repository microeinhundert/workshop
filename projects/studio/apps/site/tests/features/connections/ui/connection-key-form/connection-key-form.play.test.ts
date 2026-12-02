// @vitest-environment happy-dom

import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { inertHtmlHost } from '@microeinhundert/test-kit/features/views/lib/inert-html-host.ts';
import { Array, Effect, Layer, Predicate, Schema } from 'effect';

import { SHORT_KEY_MESSAGE } from '#src/features/connections/model/connection-request.ts';
import { ConnectionKeyForm } from '#src/features/connections/ui/connection-key-form/connection-key-form.ts';
import { IDLE_FORM, KEY_FIELD } from '#tests/helpers/connection-key-form-fixtures.ts';
import { TEST_KEY } from '#tests/helpers/studio-network.ts';

layer(inertHtmlHost.pipe(Layer.provideMerge(TestHost.layer())))('Connection key form play', (it) => {
  it.effect('clears a valid key as it submits it', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ConnectionKeyForm, IDLE_FORM);

      yield* play.type(KEY_FIELD, TEST_KEY);
      yield* play.expect(KEY_FIELD).toHaveValue(TEST_KEY);
      yield* play.submit(Locator.tag('form'));

      yield* play.expect(KEY_FIELD).toHaveValue('');
      yield* play.expect(KEY_FIELD).toHaveAttribute('aria-invalid', false);
    });
  });

  it.effect('marks a short key invalid with its error, keeps it and focuses the field', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ConnectionKeyForm, IDLE_FORM);

      yield* play.type(KEY_FIELD, 'short');
      yield* play.submit(Locator.tag('form'));

      yield* play.expect(KEY_FIELD).toHaveAttribute('aria-invalid', 'true');
      yield* play.expect(KEY_FIELD).toHaveValue('short');
      yield* play.expect(HtmlLocator.role('alert')).toHaveText(SHORT_KEY_MESSAGE);
      assert.isTrue(
        Array.some(play.root.log(), (entry) => {
          return Predicate.isTagged(entry, 'CommandStarted') && entry.name === 'HtmlCommand.focus';
        }),
      );
    });
  });

  it.effect('keeps a typed key out of what its message log records', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ConnectionKeyForm, IDLE_FORM);

      yield* play.type(KEY_FIELD, TEST_KEY);
      yield* play.submit(Locator.tag('form'));

      const log = yield* Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown))(play.root.log());

      assert.include(log, 'UpdatedKey');
      assert.include(log, 'Submitted');
      assert.notInclude(log, TEST_KEY);
    });
  });
});
