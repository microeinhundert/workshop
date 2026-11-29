import { noOptionalUndefined } from '#src/app/lint/no-optional-undefined.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'optionalUndefined',
};

ruleTester.run('studio/no-optional-undefined', noOptionalUndefined, {
  invalid: [
    {
      code: 'interface User { readonly name?: string | undefined }',
      errors: [ERROR],
      output: 'interface User { readonly name?: string }',
    },
    {
      code: 'type User = { name?: undefined | string };',
      errors: [ERROR],
      output: 'type User = { name?: string };',
    },
    {
      code: 'interface Props { readonly id?: string | undefined | number }',
      errors: [ERROR],
      output: 'interface Props { readonly id?: string | number }',
    },
    {
      code: 'interface Props { readonly done?: (() => void) | undefined }',
      errors: [ERROR],
      output: 'interface Props { readonly done?: (() => void) }',
    },
    {
      code: 'interface Props { readonly done?: undefined | (() => void) }',
      errors: [ERROR],
      output: 'interface Props { readonly done?: (() => void) }',
    },
    {
      code: 'class Box { value?: number | undefined; }',
      errors: [ERROR],
      output: 'class Box { value?: number; }',
    },
    {
      code: 'interface Wide { readonly value?: undefined | string | undefined }',
      errors: [ERROR],
      output: null,
    },
  ],
  valid: [
    'interface User { readonly name?: string }',
    'interface User { readonly name: string | undefined }',
    'interface Box { readonly value?: Option<string | undefined> }',
    'interface Empty { readonly value?: undefined }',
    'class Box { value: number | undefined; }',
    'const greet = (name?: string | undefined) => name;',
  ],
});
