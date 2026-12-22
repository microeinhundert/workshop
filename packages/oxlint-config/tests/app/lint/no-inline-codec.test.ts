import { noInlineCodec } from '#src/app/lint/no-inline-codec.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'inlineCodec',
};

/**
 * The diagnostic each rejected HTTP schema constructor reports.
 */
const HTTP_ERROR = {
  messageId: 'inlineHttpCodec',
};

ruleTester.run('house/no-inline-codec', noInlineCodec, {
  invalid: [
    {
      code: "import * as S from 'effect/Schema'; const read = (json) => { return S.decodeEffect(schema)(json); };",
      errors: [ERROR],
      name: 'a namespace import of a subpath',
    },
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
      code: 'const isReady = (state) => { return Schema.is(Ready)(state); };',
      errors: [
        {
          message: '`Schema.is(…)` builds its parser on every call, and compiles any schema built inline again. Build it once, as a module-scope constant or in a factory that runs once per schema, and call that.',
        },
      ],
      name: 'a guard built and applied in one expression',
    },
    {
      code: 'const isReady = (state) => { return state.pipe(Schema.is(Ready)); };',
      errors: [ERROR],
      name: 'a guard built as a step of a pipe',
    },
    {
      code: 'const respond = (body) => { return HttpServerResponse.schemaJson(Status)(body, options); };',
      errors: [HTTP_ERROR],
    },
    {
      code: 'const encode = Effect.fnUntraced(function* (body) { return yield* HttpBody.jsonSchema(Status)(body); });',
      errors: [HTTP_ERROR],
    },
    {
      code: 'const read = (response) => { return HttpClientResponse.schemaBodyJson(Status)(response); };',
      errors: [HTTP_ERROR],
    },
    {
      code: 'const read = function (response) { return HttpIncomingMessage.schemaHeaders(Headers)(response); };',
      errors: [HTTP_ERROR],
    },
    {
      code: 'const write = (body) => { return HttpClientRequest.schemaBodyJson(Status)(body); };',
      errors: [HTTP_ERROR],
    },
    {
      code: 'const read = () => { return HttpServerRequest.schemaBodyForm(Upload); };',
      errors: [HTTP_ERROR],
    },
    {
      code: 'const read = (request) => { return HttpServerRequest.schemaBodyJson(Status); };',
      errors: [HTTP_ERROR],
    },
    {
      code: 'const read = Effect.fnUntraced(function* () { return yield* KeyHeaders.pipe(HttpServerRequest.schemaHeaders, Effect.option); });',
      errors: [HTTP_ERROR],
    },
    {
      code: 'const read = () => { return pipe(Query, HttpRouter.schemaParams); };',
      errors: [HTTP_ERROR],
    },
    {
      code: 'const read = () => { return Effect.all([HttpRouter.schemaPathParams(Params), HttpServerRequest.schemaCookies(Jar)]); };',
      errors: [HTTP_ERROR, HTTP_ERROR],
    },
    {
      code: 'const read = (json) => { return json.pipe(Schema.decodeUnknownEffect(Settings)); };',
      errors: [ERROR],
      name: 'a step of .pipe',
    },
    {
      code: "import { pipe, Schema } from 'effect'; const read = (json) => { return pipe(json, Schema.decodeUnknownEffect(Settings)); };",
      errors: [ERROR],
      name: 'a step of pipe',
    },
    {
      code: 'const read = (request) => { return request.text.pipe(Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(Settings)))); };',
      errors: [ERROR],
      name: 'the function of Effect.flatMap',
    },
  ],
  valid: [
    'const read = request.text.pipe(Effect.flatMap(Schema.decodeUnknownEffect(Settings)));',
    'const decodeSettings = Schema.decodeUnknownEffect(Settings); const read = (json) => { return json.pipe(decodeSettings); };',
    'const respond = HttpServerResponse.schemaJson(Status); const answer = (body) => { return respond(body, options); };',
    'const readBody = HttpClientResponse.schemaBodyJson(Status);',
    'const keyHeaders = KeyHeaders.pipe(HttpServerRequest.schemaHeaders); const read = () => { return keyHeaders.pipe(Effect.option); };',
    'const respond = (body) => { return other.HttpServerResponse.schemaJson(Status)(body); };',
    'const decodeSettings = Schema.decodeUnknownEffect(Settings); const read = (json) => { return decodeSettings(json); };',
    'const formDecoder = (schema) => { const decode = Schema.decodeEffect(schema); return (form) => { return decode(form); }; };',
    "const Wire = Domain.pipe(Schema.encodeKeys({ bflId: 'id' }));",
    "const Wire = Schema.encodeKeys({ bflId: 'id' })(Domain);",
    'const requireIdentifier = flow(Schema.decodeResult(IdentifierSchema), Result.mapError(invalidIdentifier));',
    'const value = codec.decodeEffect(schema)(json);',
  ],
});
