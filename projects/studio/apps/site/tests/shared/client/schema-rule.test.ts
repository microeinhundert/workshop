import { Validation } from '@effect/ui';
import { assert, describe, it } from '@effect/vitest';
import { Redacted, Schema } from 'effect';

import { redactedSchemaRule, schemaRule } from '#src/shared/client/schema-rule.ts';

/**
 * A passcode: at least six characters, which its check says.
 */
const PasscodeSchema = Schema.String.check(
  Schema.isMinLength(6, {
    message: 'Use at least 6 characters.',
  }),
);

/**
 * A form with a plain code and a secret passcode, each judged by the passcode schema.
 */
const Codes = Validation.make({
  code: {
    rules: [schemaRule(PasscodeSchema, 'Enter a code.')],
  },
  secret: {
    rules: [redactedSchemaRule(PasscodeSchema, 'Enter a passcode.')],
    value: Schema.Redacted(Schema.String),
  },
});

/**
 * The fields of the form holding a code and a secret, once a submit was tried.
 */
const fieldsOf = (code: string, secret: string) => {
  return Codes.validate(
    Codes.submit(
      Codes.init({
        code,
        secret: Redacted.make(secret),
      }),
    ),
  ).fields;
};

describe('Schema rule', () => {
  it('passes the values its schema decodes', () => {
    const fields = fieldsOf('123456', '654321');

    assert.deepStrictEqual([fields.code._tag, fields.secret._tag], ['Valid', 'Valid']);
  });

  it('refuses a value with the message of its failing check, judging a secret by the value it holds', () => {
    const fields = fieldsOf('123', '321');

    assert.deepInclude(fields.code, {
      errors: ['Use at least 6 characters.'],
    });
    assert.deepInclude(fields.secret, {
      errors: ['Use at least 6 characters.'],
    });
  });
});
