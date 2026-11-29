import { noUnknownReturns } from '#src/app/lint/no-unknown-returns.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'unknownReturn',
};

ruleTester.run('studio/no-unknown-returns', noUnknownReturns, {
  invalid: [
    {
      code: 'function load(): Readonly<unknown> { return input; }',
      errors: [ERROR],
      name: 'unknown inside Readonly',
    },
    {
      code: 'function load(): Promise<Required<unknown>> { return promise; }',
      errors: [ERROR],
      name: 'a promise of a wrapped unknown',
    },
    {
      code: 'function load(): unknown { return input; }',
      errors: [ERROR],
    },
    {
      code: 'const load = (): unknown => input;',
      errors: [ERROR],
    },
    {
      code: 'type Loader = () => unknown;',
      errors: [ERROR],
    },
    {
      code: 'interface Loader { load(): unknown }',
      errors: [ERROR],
    },
    {
      code: 'declare function load(): unknown;',
      errors: [ERROR],
    },
    {
      code: 'function load(): string | unknown { return input; }',
      errors: [ERROR],
    },
    {
      code: 'function load(): Promise<unknown> { return promise; }',
      errors: [ERROR],
    },
    {
      code: 'type UnknownValue = unknown; function load(): UnknownValue { return input; }',
      errors: [ERROR],
    },
    {
      code: 'type Item = unknown; type Fallback<Input> = Input extends infer Item ? string : () => Item;',
      errors: [ERROR],
    },
    {
      code: 'function outer() { type Result = unknown; function load(): Result { return input; } }',
      errors: [ERROR],
    },
    {
      code: 'type Identity<T> = T; function load(): Identity<unknown> { return input; }',
      errors: [ERROR],
    },
    {
      code: 'type Identity<T> = T; type Wrapped<T> = Promise<Identity<T>>; function load(): Wrapped<unknown> { return promise; }',
      errors: [ERROR],
    },
  ],
  valid: [
    'type Readonly<T> = { readonly value: T }; function load(): Readonly<unknown> { return input; }',
    'type ImportedValue = unknown;',
    'function parse(): ImportedValue { return input; }',
    'function parse(): User { return user; }',
    'function infer() { return input; }',
    'function generic<Value>(): Value { return value; }',
    'type Value = unknown; function generic<Value>(): Value { return value; }',
    'type Key = unknown; type Mapped<Input> = { [Key in keyof Input]: () => Key };',
    'type Item = unknown; type Unpacked<Input> = Input extends Promise<infer Item> ? () => Item : never;',
    'function cause(): { cause: unknown } { return { cause: input }; }',
    'type Result = { value: unknown }; function load(): Result { return result; }',
    'function load(): Promise<User> { return promise; }',
    'type Identity<T> = T; function load(): Identity<User> { return user; }',
    'type Value = unknown; function outer() { type Value = User; function load(): Value { return user; } }',
  ],
});
