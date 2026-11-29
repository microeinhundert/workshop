import { pipe, String } from 'effect';

import { noInterpolatedJson } from '#src/app/lint/no-interpolated-json.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'interpolatedJson',
};

/**
 * Source whose `#{…}` holes become the placeholders of a template literal, which a plain string must not spell.
 */
const interpolating = (code: string) => {
  return pipe(code, String.replaceAll('#{', String.concat('$', '{')));
};

ruleTester.run('studio/no-interpolated-json', noInterpolatedJson, {
  invalid: [
    {
      code: interpolating('const body = `{"name":"#{name}"}`;'),
      errors: [ERROR],
      name: 'value inside a JSON object',
    },
    {
      code: interpolating('const body = `{"id":1,"params":#{params}}`;'),
      errors: [ERROR],
      name: 'JSON fragment spliced into an object',
    },
    {
      code: interpolating('const body = `[{"id":#{id}}]`;'),
      errors: [ERROR],
      name: 'JSON array',
    },
    {
      code: interpolating('const body = `#{prefix}, { "name": "#{name}" }`;'),
      errors: [ERROR],
      name: 'spaced object after another value',
    },
    {
      code: interpolating('const body = `{"#{key}":1}`;'),
      errors: [ERROR],
      name: 'interpolated key',
    },
    {
      code: `const body = '{"name":"' + name + '"}';`,
      errors: [ERROR],
      name: 'value concatenated into a JSON object',
    },
    {
      code: interpolating('const body = \'{"id":1,\' + `"params":#{params}` + \'}\';'),
      errors: [ERROR],
      name: 'concatenation chain with a template literal',
    },
  ],
  valid: [
    `const body = '{"name":' + '"studio"}';`,
    "const path = '/drafts/' + draftId;",
    'const total = count + 1;',
    'const body = `{"name":"studio"}`;',
    interpolating('const path = `/drafts/#{draftId}`;'),
    interpolating('const message = `Unknown field "#{field}"`;'),
    interpolating('const rule = `.#{name} { color: red }`;'),
  ],
});
