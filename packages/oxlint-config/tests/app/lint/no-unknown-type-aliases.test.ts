import { noUnknownTypeAliases } from '#src/app/lint/no-unknown-type-aliases.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'unknownAlias',
};

ruleTester.run('studio/no-unknown-type-aliases', noUnknownTypeAliases, {
  invalid: [
    {
      code: 'type Payload = Readonly<unknown>;',
      errors: [ERROR],
      name: 'unknown inside Readonly',
    },
    {
      code: 'type Payload = NonNullable<Partial<unknown>>;',
      errors: [ERROR],
      name: 'unknown inside nested wrappers',
    },
    {
      code: 'type Alias = unknown;',
      errors: [ERROR],
    },
    {
      code: 'type Current = unknown;',
      errors: [ERROR],
    },
    {
      code: 'type UnknownValue = unknown; type Alias = UnknownValue;',
      errors: [ERROR, ERROR],
    },
    {
      code: 'type Payload = string | unknown;',
      errors: [ERROR],
    },
    {
      code: 'type Payload = string | unknown; type NestedPayload = number | Payload;',
      errors: [ERROR, ERROR],
    },
    {
      code: 'type Identity<T> = T; type Payload = Identity<unknown>;',
      errors: [ERROR],
    },
    {
      code: 'type Identity<T> = T; type Wrapped<T> = Identity<T>; type Payload = Wrapped<unknown>;',
      errors: [ERROR],
    },
    {
      code: 'function outer() { type Payload = unknown; }',
      errors: [ERROR],
    },
  ],
  valid: [
    'type Readonly<T> = { readonly value: T }; type Payload = Readonly<unknown>;',
    'type User = { readonly id: string };',
    'type Alias = string; type UserId = Alias;',
    'type Payload = string | number;',
    'type Box<T> = { readonly value: T }; type Payload = Box<unknown>;',
  ],
});
