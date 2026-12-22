import { noInterpolatedJson } from '#src/app/lint/no-interpolated-json.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'interpolatedJson',
};

ruleTester.run('house/no-interpolated-json', noInterpolatedJson, {
  invalid: [
    {
      code: 'const body = `{"name":"${name}"}`;',
      errors: [
        {
          message: 'Do not build JSON in a template literal or with `+`, which leaves values unescaped. Describe the shape with a `Schema` and encode it with a `Schema.fromJsonString` codec.',
        },
      ],
      filename: 'src/shared/model/drafts.ts',
      name: 'a module of the source, told to encode through a codec',
    },
    {
      code: 'const answer = `{"name":"${name}"}`;',
      errors: [
        {
          message:
            'Do not build JSON in a template literal or with `+`, which leaves values unescaped. Write a fixture as one whole JSON text with its values in it (`\'{"name":"atlas"}\'`), or, where a value varies, encode the whole value with a module constant, `const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Json))`.',
        },
      ],
      filename: 'tests/shared/model/drafts.test.ts',
      name: 'a fixture of a test, told to write the whole text',
    },
    {
      code: `const answer = '{"name":"' + name + '"}';`,
      errors: [
        {
          messageId: 'interpolatedFixture',
        },
      ],
      filename: 'tests/helpers/answers.ts',
      name: 'a fixture a test helper concatenates',
    },
    {
      code: 'const body = `{"name":"${name}"}`;',
      errors: [ERROR],
      name: 'value inside a JSON object',
    },
    {
      code: 'const body = `{"id":1,"params":${params}}`;',
      errors: [ERROR],
      name: 'JSON fragment spliced into an object',
    },
    {
      code: 'const body = `[{"id":${id}}]`;',
      errors: [ERROR],
      name: 'JSON array',
    },
    {
      code: 'const body = `${prefix}, { "name": "${name}" }`;',
      errors: [ERROR],
      name: 'spaced object after another value',
    },
    {
      code: 'const body = `{"${key}":1}`;',
      errors: [ERROR],
      name: 'interpolated key',
    },
    {
      code: `const body = '{"name":"' + name + '"}';`,
      errors: [ERROR],
      name: 'value concatenated into a JSON object',
    },
    {
      code: 'const body = \'{"id":1,\' + `"params":${params}` + \'}\';',
      errors: [ERROR],
      name: 'concatenation chain with a template literal',
    },
  ],
  valid: [
    `const body = '{"name":' + '"atlas"}';`,
    "const path = '/drafts/' + draftId;",
    'const total = count + 1;',
    'const body = `{"name":"atlas"}`;',
    'const path = `/drafts/${draftId}`;',
    'const message = `Unknown field "${field}"`;',
    'const rule = `.${name} { color: red }`;',
  ],
});
