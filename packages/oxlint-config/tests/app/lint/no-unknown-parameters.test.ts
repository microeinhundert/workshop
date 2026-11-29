import { noUnknownParameters } from '#src/app/lint/no-unknown-parameters.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'unknownParameter',
};

ruleTester.run('studio/no-unknown-parameters', noUnknownParameters, {
  invalid: [
    {
      code: 'function parse(value: Readonly<unknown>): void {}',
      errors: [ERROR],
      name: 'unknown inside Readonly',
    },
    {
      code: 'function parse(value: NonNullable<unknown>): void {}',
      errors: [ERROR],
      name: 'unknown inside NonNullable',
    },
    {
      code: 'type Input = string | unknown; function parse(value: Input): void {}',
      errors: [ERROR],
      name: 'a local alias containing unknown',
    },
    {
      code: 'function parse(value: unknown): void {}',
      errors: [ERROR],
    },
    {
      code: 'function parse(value: string | unknown): void {}',
      errors: [ERROR],
    },
    {
      code: 'function parse(value: string | (number | unknown)): void {}',
      errors: [ERROR],
    },
    {
      code: 'function isString(value: unknown, context: unknown): value is string { return true; }',
      errors: [
        {
          ...ERROR,
          data: {
            parameter: 'context',
          },
        },
      ],
    },
    {
      code: 'export function parse({ value }: unknown = {}): void {}',
      errors: [
        {
          ...ERROR,
          data: {
            parameter: '{ value }',
          },
        },
      ],
    },
  ],
  valid: [
    'type Readonly<T> = { readonly value: T }; function parse(value: Readonly<unknown>): void {}',
    'function enrich(cause: unknown): void {}',
    'function enrich(cause: Error | unknown): void {}',
    'function isString(value: unknown): value is string { return true; }',
    'const isString = (value: unknown): value is string => true;',
    'function assertString(value: unknown): asserts value is string {}',
    'type Guard = (value: unknown) => value is string;',
    'declare function isString(value: unknown): value is string;',
    'type Guards = { isString(value: unknown): value is string };',
    'function parse(value: string | number): void {}',
  ],
});
