import { HtmlCommand } from '@effect/ui/html';
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, Redacted } from 'effect';

import { INVALID_KEY_NOTICE } from '#src/features/connections/model/connection-view.ts';
import { ConnectionKeyFormEvents, ConnectionKeyFormMessage } from '#src/features/connections/ui/connection-key-form/connection-key-form-messages.ts';
import { keyFieldState } from '#src/features/connections/ui/connection-key-form/connection-key-form-state.ts';
import { ConnectionKeyForm } from '#src/features/connections/ui/connection-key-form/connection-key-form.ts';
import { IDLE_FORM } from '#tests/helpers/connection-key-form-fixtures.ts';
import { TEST_KEY } from '#tests/helpers/studio-network.ts';

/**
 * The message of a key typed into the field.
 */
const typed = (key: string) => {
  return ConnectionKeyFormMessage.UpdatedKey({
    key: Redacted.make(key),
  });
};

describe('Connection key form story', () => {
  it.effect('tells the page a valid key, redacted, and clears the field', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(ConnectionKeyForm, IDLE_FORM);

      story
        .send(typed(TEST_KEY))
        .send(ConnectionKeyFormMessage.SubmittedForm())
        .emitted(
          ConnectionKeyFormEvents.Submitted({
            key: Redacted.make(TEST_KEY),
          }),
        );

      assert.strictEqual(Redacted.value(story.model.form.values.key), '');
    });
  });

  it.effect('shows an empty or short key as the field’s error and focuses the field, telling the page nothing', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(ConnectionKeyForm, IDLE_FORM);

      story.send(ConnectionKeyFormMessage.SubmittedForm()).expectHas(HtmlCommand.Focus);
      const empty = keyFieldState(story.model.form, Option.none());
      story.resolve(HtmlCommand.Focus, {
        found: true,
      });
      story.send(typed('short')).send(ConnectionKeyFormMessage.SubmittedForm()).expectHas(HtmlCommand.Focus);
      const short = keyFieldState(story.model.form, Option.none());

      assert.deepStrictEqual([empty.invalid, empty.error, short.invalid, short.error], [true, INVALID_KEY_NOTICE, true, INVALID_KEY_NOTICE]);
      story.resolve(HtmlCommand.Focus, {
        found: true,
      });
    });
  });

  it.effect('shows the server’s rejection only while no key was typed since the last submit', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(ConnectionKeyForm, IDLE_FORM);
      const rejection = Option.some('Enter a valid BFL key');

      const before = keyFieldState(story.model.form, rejection);
      story.send(typed('b'));
      const after = keyFieldState(story.model.form, rejection);

      assert.deepStrictEqual([before.invalid, before.error, after.error], [true, 'Enter a valid BFL key', undefined]);
    });
  });

  it.effect('ignores a key typed or submitted while the page verifies a key', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(ConnectionKeyForm, {
        ...IDLE_FORM,
        busy: true,
      });

      story.send(typed(TEST_KEY)).send(ConnectionKeyFormMessage.SubmittedForm());

      assert.strictEqual(Redacted.value(story.model.form.values.key), '');
    });
  });
});
