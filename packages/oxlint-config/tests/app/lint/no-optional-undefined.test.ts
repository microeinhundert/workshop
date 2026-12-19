import { noOptionalUndefined } from '#src/app/lint/no-optional-undefined.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'optionalUndefined',
};

ruleTester.run('house/no-optional-undefined', noOptionalUndefined, {
  invalid: [
    {
      code: 'interface User { readonly name?: string | undefined }',
      errors: [
        {
          ...ERROR,
          suggestions: [
            {
              messageId: 'dropUndefined',
              output: 'interface User { readonly name?: string }',
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: 'type User = { name?: undefined | string };',
      errors: [
        {
          ...ERROR,
          suggestions: [
            {
              messageId: 'dropUndefined',
              output: 'type User = { name?: string };',
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: 'interface Props { readonly id?: string | undefined | number }',
      errors: [
        {
          ...ERROR,
          suggestions: [
            {
              messageId: 'dropUndefined',
              output: 'interface Props { readonly id?: string | number }',
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: 'interface Props { readonly done?: (() => void) | undefined }',
      errors: [
        {
          ...ERROR,
          suggestions: [
            {
              messageId: 'dropUndefined',
              output: 'interface Props { readonly done?: (() => void) }',
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: 'interface Props { readonly done?: undefined | (() => void) }',
      errors: [
        {
          ...ERROR,
          suggestions: [
            {
              messageId: 'dropUndefined',
              output: 'interface Props { readonly done?: (() => void) }',
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: 'class Box { value?: number | undefined; }',
      errors: [
        {
          ...ERROR,
          suggestions: [
            {
              messageId: 'dropUndefined',
              output: 'class Box { value?: number; }',
            },
          ],
        },
      ],
      output: null,
    },
    {
      code: 'interface Wide { readonly value?: undefined | string | undefined }',
      errors: [ERROR],
      output: null,
    },
    {
      code: 'type Maybe = string | undefined; interface User { readonly name?: Maybe }',
      errors: [ERROR],
      name: 'a local alias containing undefined',
      output: null,
    },
    {
      code: 'type Maybe<T> = T | undefined; class Box { value?: Maybe<number>; }',
      errors: [ERROR],
      name: 'a generic local alias containing undefined',
      output: null,
    },
    {
      code: 'type Missing = undefined; interface User { readonly name?: string | Missing }',
      errors: [ERROR],
      name: 'a union member aliasing undefined',
      output: null,
    },
    {
      code: 'interface Empty { readonly value?: undefined }',
      errors: [ERROR],
      name: 'a bare undefined',
      output: null,
    },
    {
      code: 'type Flags = { [K in Keys]?: boolean | undefined };',
      errors: [
        {
          ...ERROR,
          suggestions: [
            {
              messageId: 'dropUndefined',
              output: 'type Flags = { [K in Keys]?: boolean };',
            },
          ],
        },
      ],
      name: 'an optional mapped type',
      output: null,
    },
    {
      code: 'type Flags = { readonly [K in Keys]+?: undefined };',
      errors: [ERROR],
      name: 'a mapped type made optional with +?',
      output: null,
    },
    {
      code: 'interface User { readonly name?: Readonly<string | undefined> }',
      errors: [ERROR],
      name: 'a transparent wrapper that keeps undefined',
      output: null,
    },
  ],
  valid: [
    'interface User { readonly name?: NonNullable<string | undefined> }',
    'type Name = NonNullable<string | undefined>; interface User { readonly name?: Name }',
    'interface User { readonly name?: string }',
    'interface User { readonly name: string | undefined }',
    'interface Box { readonly value?: Option<string | undefined> }',
    'type Flags = { [K in Keys]-?: boolean | undefined };',
    'type Flags = { [K in Keys]: boolean | undefined };',
    'type Maybe = string | null; interface User { readonly name?: Maybe }',
    'interface User { readonly name?: Box<undefined> }',
    'class Box { value: number | undefined; }',
    'const greet = (name?: string | undefined) => name;',
  ],
});
