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
    {
      code: 'const respond = (body) => { return HttpServerResponse.schemaJson(Status)(body, options); };',
      errors: [ERROR],
    },
    {
      code: 'const encode = Effect.fnUntraced(function* (body) { return yield* HttpBody.jsonSchema(Status)(body); });',
      errors: [ERROR],
    },
    {
      code: 'const read = (response) => { return HttpClientResponse.schemaBodyJson(Status)(response); };',
      errors: [ERROR],
    },
    {
      code: 'const read = function (response) { return HttpIncomingMessage.schemaHeaders(Headers)(response); };',
      errors: [ERROR],
    },
    {
      code: 'const write = (body) => { return HttpClientRequest.schemaBodyJson(Status)(body); };',
      errors: [ERROR],
    },
  ],
  valid: [
    'const respond = HttpServerResponse.schemaJson(Status); const answer = (body) => { return respond(body, options); };',
    'const readBody = HttpClientResponse.schemaBodyJson(Status);',
    'const read = (request) => { return HttpServerRequest.schemaBodyJson(Status); };',
    'const respond = (body) => { return other.HttpServerResponse.schemaJson(Status)(body); };',
    'const decodeSettings = Schema.decodeUnknownEffect(Settings); const read = (json) => { return decodeSettings(json); };',
    'const formDecoder = (schema) => { const decode = Schema.decodeEffect(schema); return (form) => { return decode(form); }; };',
    "const Wire = Domain.pipe(Schema.encodeKeys({ bflId: 'id' }));",
    "const Wire = Schema.encodeKeys({ bflId: 'id' })(Domain);",
    'const requireIdentifier = flow(Schema.decodeResult(IdentifierSchema), Result.mapError(invalidIdentifier));',
    'const value = codec.decodeEffect(schema)(json);',
  ],
});
