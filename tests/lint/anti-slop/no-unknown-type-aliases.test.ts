import { ruleTester } from '#tests/lint/rule-tester.ts';
import { noUnknownTypeAliasesRule } from '#tooling/lint/anti-slop/rules/no-unknown-type-aliases.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = { messageId: 'unknownAlias' };

ruleTester.run('anti-slop/no-unknown-type-aliases', noUnknownTypeAliasesRule, {
  invalid: [
    { code: 'type Alias = unknown;', errors: [ERROR] },
    { code: 'type Current = unknown;', errors: [ERROR] },
    { code: 'type UnknownValue = unknown; type Alias = UnknownValue;', errors: [ERROR, ERROR] },
    { code: 'type Payload = string | unknown;', errors: [ERROR] },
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
  valid: ['type User = { readonly id: string };', 'type Alias = string; type UserId = Alias;', 'type Payload = string | number;', 'type Box<T> = { readonly value: T }; type Payload = Box<unknown>;'],
});
