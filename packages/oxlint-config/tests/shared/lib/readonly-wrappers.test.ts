import { describe } from '@effect/vitest';

import { readonlyTypes } from '#src/app/lint/readonly-types.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

describe('house/readonly-types Readonly wrappers', () => {
  ruleTester.run('house/readonly-types', readonlyTypes, {
    invalid: [
      {
        code: 'type Crates = Readonly<{ a: string; readonly b: number }>;',
        errors: [
          {
            messageId: 'readonlyWrapper',
          },
          {
            messageId: 'readonlyMember',
          },
        ],
        output: 'type Crates = { readonly a: string; readonly b: number };',
      },
      {
        code: 'type Crates = (Readonly<{ a: string }>);',
        errors: [
          {
            messageId: 'readonlyWrapper',
          },
          {
            messageId: 'readonlyMember',
          },
        ],
        output: 'type Crates = ({ readonly a: string });',
      },
      {
        code: 'interface Crate { readonly a: string } type Crates = Readonly<Crate>;',
        errors: [
          {
            messageId: 'readonlyWrapper',
          },
        ],
        output: 'interface Crate { readonly a: string } type Crates = Crate;',
      },
      {
        code: "import { Crate } from './crate.ts'; type Crates = Readonly<Crate>;",
        errors: [
          {
            messageId: 'readonlyGeneric',
          },
        ],
        name: 'a class or schema type that the rule never made readonly stays mutable',
        output: null,
      },
      {
        code: 'type Crate = typeof CrateSchema.Type; type Crates = Readonly<Crate>;',
        errors: [
          {
            messageId: 'readonlyGeneric',
          },
        ],
        name: 'an alias of another type',
        output: null,
      },
      {
        code: 'type Crate<T> = { readonly a: T }; export type Crates = Readonly<Crate<string>>;',
        errors: [
          {
            messageId: 'readonlyWrapper',
          },
        ],
        output: 'type Crate<T> = { readonly a: T }; export type Crates = Crate<string>;',
      },
      {
        code: 'type Crates<T> = Readonly<T>;',
        errors: [
          {
            messageId: 'readonlyGeneric',
          },
        ],
        output: null,
      },
      {
        code: "import type { Crate } from './crate.ts'; type Crates = Readonly<Crate>;",
        errors: [
          {
            messageId: 'readonlyGeneric',
          },
        ],
        output: null,
      },
      {
        code: "import type { Crate } from '@microeinhundert/crates'; type Crates = Readonly<Crate>;",
        errors: [
          {
            messageId: 'readonlyGeneric',
          },
        ],
        output: null,
      },
      {
        code: "import type { Crate } from 'crates'; type Crates = Readonly<Crate>;",
        errors: [
          {
            messageId: 'readonlyGeneric',
          },
        ],
        output: null,
      },
      {
        code: 'interface Crate {} type Crates<Crate> = Readonly<Crate>;',
        errors: [
          {
            messageId: 'readonlyGeneric',
          },
        ],
        output: null,
      },
      {
        code: 'const read = (options?: globalThis.Readonly<{ a: string }>) => options;',
        errors: [
          {
            messageId: 'readonlyWrapper',
          },
          {
            messageId: 'readonlyMember',
          },
        ],
        output: 'const read = (options?: { readonly a: string }) => options;',
      },
    ],
    valid: ['type Readonly<T> = { readonly value: T }; type Crates = Readonly<string>;', "declare module 'studio:crates' { interface Crates { names: Readonly<Record<string, string>>; list: ReadonlyArray<string> } }"],
  });
});
