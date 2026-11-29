import { noObjectParameters } from '#src/app/lint/no-object-parameters.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'objectParameter',
};

ruleTester.run('studio/no-object-parameters', noObjectParameters, {
  invalid: [
    {
      code: 'function f(value: NonNullable<object>) {}',
      errors: [ERROR],
      name: 'object inside NonNullable',
    },
    {
      code: 'function f(value: Readonly<object>) {}',
      errors: [ERROR],
      name: 'object inside Readonly',
    },
    {
      code: 'type Alias = Partial<Required<object>>; function f(value: Alias) {}',
      errors: [ERROR],
      name: 'an alias of nested wrappers',
    },
    {
      code: 'function f(value: object) {}',
      errors: [ERROR],
    },
    {
      code: 'type Alias = object; function f(value: Alias) {}',
      errors: [ERROR],
    },
    {
      code: 'type Alias = (object); function f(value: Alias) {}',
      errors: [ERROR],
    },
    {
      code: 'type Item = object; type Fallback<Input> = Input extends infer Item ? string : (value: Item) => void;',
      errors: [ERROR],
    },
    {
      code: 'function consume(value: object = {}): void {}',
      errors: [
        {
          ...ERROR,
          data: {
            parameter: 'value',
          },
        },
      ],
    },
    {
      code: 'function consume({ value }: object = {}): void {}',
      errors: [
        {
          ...ERROR,
          data: {
            parameter: '{ value }',
          },
        },
      ],
    },
    {
      code: 'type Bag = object; function consume({ value }: Bag): void {}',
      errors: [
        {
          ...ERROR,
          data: {
            parameter: '{ value }',
          },
        },
      ],
    },
    {
      code: 'function outer() { type Payload = object; function consume(value: Payload) {} }',
      errors: [ERROR],
    },
    {
      code: 'function outer() { function consume(value: Payload) {} type Payload = object; }',
      errors: [ERROR],
    },
    {
      code: 'type Identity<T> = T; function consume(value: Identity<object>) {}',
      errors: [ERROR],
    },
    {
      code: 'type Identity<T> = T; type Wrapped<T> = Identity<T>; function consume(value: Wrapped<object>) {}',
      errors: [ERROR],
    },
  ],
  valid: [
    'type Readonly<T> = { readonly value: T }; function f(value: Readonly<object>) {}',
    'type Alias = object;',
    'function f(value: Alias) {}',
    'interface Owner { readonly id: string } function f(value: Owner) {}',
    'function f<Value>(value: Value) {}',
    'function f<Value extends object>(value: Value) {}',
    'function f<Value extends Owner, Owner extends { readonly id: string }>(value: Value) {}',
    'type Owner = { readonly id: string }; function f<Value extends Owner>(value: Value) {}',
    'type Alias = object; function consume<Alias>(value: Alias) {}',
    'type Alias = object; type Consumer<Alias> = (value: Alias) => void;',
    'type Alias = object; interface Consumer<Alias> { consume(value: Alias): void }',
    'type Key = object; type Mapped<Input> = { [Key in keyof Input]: (value: Key) => void };',
    'type Item = object; type Unpacked<Input> = Input extends Promise<infer Item> ? (value: Item) => void : never;',
    'type Payload = object; function outer() { type Payload = { readonly id: string }; function consume(value: Payload) {} }',
    'type Identity<T> = T; function consume<Identity>(value: Identity) {}',
    'function one() { type Payload = object; } function two() { function consume(value: Payload) {} }',
  ],
});
