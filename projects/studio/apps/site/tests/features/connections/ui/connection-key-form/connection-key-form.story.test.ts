import type { Validation } from '@effect/ui';
import { HtmlCommand } from '@effect/ui/html';
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Function, Match, Option, Redacted } from 'effect';

import { SHORT_KEY_MESSAGE } from '#src/features/connections/model/connection-request.ts';
import { MISSING_KEY_NOTICE } from '#src/features/connections/model/connection-view.ts';
import { ConnectionKeyFormEvents, ConnectionKeyFormMessage } from '#src/features/connections/ui/connection-key-form/connection-key-form-messages.ts';
import { ConnectionKeyValidation, keyFieldState } from '#src/features/connections/ui/connection-key-form/connection-key-form-state.ts';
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

/**
 * The errors a validated field shows, none while it is not invalid.
 */
const errorsOf = (field: Validation.Field<unknown>): readonly string[] => {
  return Match.value(field).pipe(
    Match.tag('Invalid', ({ errors }) => {
      return errors;
    }),
    Match.orElse(Function.constant([])),
  );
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
      const empty = ConnectionKeyValidation.validate(story.model.form).fields.key;
      story.resolve(HtmlCommand.Focus, {
        found: true,
      });
      story.send(typed('short')).send(ConnectionKeyFormMessage.SubmittedForm()).expectHas(HtmlCommand.Focus);
      const short = ConnectionKeyValidation.validate(story.model.form).fields.key;

      assert.deepStrictEqual(Array.map([empty, short], errorsOf), [[MISSING_KEY_NOTICE], [SHORT_KEY_MESSAGE]]);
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
