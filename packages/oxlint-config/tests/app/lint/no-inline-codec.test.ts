import { noInlineCodec } from '#src/app/lint/no-inline-codec.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'inlineCodec',
};

ruleTester.run('studio/no-inline-codec', noInlineCodec, {
  invalid: [
    {
      code: 'const read = (json) => { return Schema.decodeEffect(schema)(json); };',
      errors: [ERROR],
    },
    {
      code: 'const write = (value) => { return Schema.encodeEffect(Schema.fromJsonString(schema))(value); };',
      errors: [ERROR],
    },
    {
      code: 'const value = Schema.decodeUnknownOption(Schema.Json)(found.value);',
      errors: [ERROR],
    },
    {
      code: 'const value = Schema.decodeUnknownSync(Settings)(input, options);',
      errors: [ERROR],
    },
    {
      code: 'const value = Schema.encodeResult(Settings)(settings);',
      errors: [ERROR],
    },
  ],
  valid: [
    'const decodeSettings = Schema.decodeUnknownEffect(Settings); const read = (json) => { return decodeSettings(json); };',
    'const formDecoder = (schema) => { const decode = Schema.decodeEffect(schema); return (form) => { return decode(form); }; };',
    "const Wire = Domain.pipe(Schema.encodeKeys({ bflId: 'id' }));",
    "const Wire = Schema.encodeKeys({ bflId: 'id' })(Domain);",
    'const requireIdentifier = flow(Schema.decodeResult(IdentifierSchema), Result.mapError(invalidIdentifier));',
    'const value = codec.decodeEffect(schema)(json);',
  ],
});
