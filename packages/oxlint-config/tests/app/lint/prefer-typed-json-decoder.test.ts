import { preferTypedJsonDecoder } from '#src/app/lint/prefer-typed-json-decoder.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'typedJsonDecoder',
};

ruleTester.run('house/prefer-typed-json-decoder', preferTypedJsonDecoder, {
  invalid: [
    {
      code: 'const decode = Schema.decodeUnknownEffect(Schema.fromJsonString(Settings));',
      errors: [ERROR],
      name: 'JSON text decoded in an effect',
    },
    {
      code: 'const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Struct({ name: Schema.String })));',
      errors: [ERROR],
      name: 'JSON text decoded to an option, by a schema written in place',
    },
    {
      code: "import { Schema as S } from 'effect'; const settings = S.decodeUnknownSync(S.fromJsonString(Settings), options);",
      errors: [ERROR],
      name: 'an aliased import and options',
    },
  ],
  valid: [
    'const decode = Schema.decodeEffect(Schema.fromJsonString(Settings));',
    'const decode = Schema.decodeUnknownEffect(Settings);',
    'const decode = Schema.decodeUnknownEffect(Schema.Array(Schema.fromJsonString(Settings)));',
    "import { Schema } from 'other'; const decode = Schema.decodeUnknownEffect(Schema.fromJsonString(Settings));",
  ],
});
