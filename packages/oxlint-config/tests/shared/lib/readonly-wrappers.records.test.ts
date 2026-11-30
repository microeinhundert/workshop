import { describe } from '@effect/vitest';

import { readonlyTypes } from '#src/app/lint/readonly-types.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

describe('studio/readonly-types record wrappers', () => {
  ruleTester.run('studio/readonly-types', readonlyTypes, {
    invalid: [
      {
        code: 'type Crates = Record<string, number>;',
        errors: [
          {
            messageId: 'recordWrapper',
          },
        ],
        output: 'type Crates = { readonly [key: string]: number };',
      },
      {
        code: 'type Crates = Record<number, number>;',
        errors: [
          {
            messageId: 'recordWrapper',
          },
        ],
        output: 'type Crates = { readonly [key: number]: number };',
      },
      {
        code: 'type Crates = Record<symbol, number>;',
        errors: [
          {
            messageId: 'recordWrapper',
          },
        ],
        output: 'type Crates = { readonly [key: symbol]: number };',
      },
      {
        code: "type Crates = Record<'a' | 'b', number>;",
        errors: [
          {
            messageId: 'recordWrapper',
          },
        ],
        output: "type Crates = { readonly [Key in 'a' | 'b']: number };",
      },
      {
        code: 'type Crates = Record<string | number, number>;',
        errors: [
          {
            messageId: 'recordWrapper',
          },
        ],
        output: 'type Crates = { readonly [Key in string | number]: number };',
      },
      {
        code: 'type Crates<Key extends string> = Record<Key, number>;',
        errors: [
          {
            messageId: 'recordWrapper',
          },
        ],
        output: 'type Crates<Key extends string> = { readonly [Property in Key]: number };',
      },
      {
        code: 'type Crates<Value> = Record<Key, Value>;',
        errors: [
          {
            messageId: 'recordWrapper',
          },
        ],
        output: 'type Crates<Value> = { readonly [Property in Key]: Value };',
      },
      {
        code: 'type Crates = Record<Key | Property | Member, number>;',
        errors: [
          {
            messageId: 'recordWrapper',
          },
        ],
        output: null,
      },
      {
        code: "import { Record } from 'effect'; type Crates = Record<string, number>;",
        errors: [
          {
            messageId: 'recordWrapper',
          },
        ],
        output: "import { Record } from 'effect'; type Crates = { readonly [key: string]: number };",
      },
      {
        code: "type Crates = Record<'a' | 'b', Record<'c' | 'd', number>>;",
        errors: [
          {
            messageId: 'recordWrapper',
          },
          {
            messageId: 'recordWrapper',
          },
        ],
        output: "type Crates = { readonly [Key in 'a' | 'b']: Record<'c' | 'd', number> };",
      },
      {
        code: 'type Crates = (Record<string, number>);',
        errors: [
          {
            messageId: 'recordWrapper',
          },
        ],
        output: 'type Crates = ({ readonly [key: string]: number });',
      },
      {
        code: 'type Crates = globalThis.Record<string, number>;',
        errors: [
          {
            messageId: 'recordWrapper',
          },
        ],
        output: 'type Crates = { readonly [key: string]: number };',
      },
      {
        code: 'type Crates<T> = Record<keyof T, number>;',
        errors: [
          {
            messageId: 'recordWrapper',
          },
        ],
        name: 'a keyof key, which a mapped type would make optional',
        output: null,
      },
      {
        code: 'type Crates<T> = Readonly<Record<(keyof T), number>>;',
        errors: [
          {
            messageId: 'readonlyGeneric',
          },
        ],
        name: 'a parenthesized keyof key under Readonly',
        output: null,
      },
      {
        code: "import { Record } from 'effect'; type Crates<T> = Record.ReadonlyRecord<keyof T, number>;",
        errors: [
          {
            messageId: 'recordWrapper',
          },
        ],
        name: 'a keyof key of an Effect ReadonlyRecord',
        output: null,
      },
      {
        code: 'type Crates = Readonly<Record<string, number>>;',
        errors: [
          {
            messageId: 'readonlyRecordWrapper',
          },
        ],
        output: 'type Crates = { readonly [key: string]: number };',
      },
      {
        code: 'type Names = Readonly<Record<string, string>>;',
        errors: [
          {
            message:
              'Declare this record type as `{ readonly [key: string]: V }` (`string`, `number` or `symbol` keys) or `{ readonly [Key in K]: V }`, not `Readonly<Record<K, V>>`; a named dictionary is the alias `type Name = { readonly [Key in string]: V }`.',
          },
        ],
        name: 'the message names the preferred record form',
        output: 'type Names = { readonly [key: string]: string };',
      },
      {
        code: "type Crates = Readonly<Record<'a' | 'b', number>>;",
        errors: [
          {
            messageId: 'readonlyRecordWrapper',
          },
        ],
        output: "type Crates = { readonly [Key in 'a' | 'b']: number };",
      },
      {
        code: "import { Record } from 'effect'; type Crates = Record.ReadonlyRecord<string, number>;",
        errors: [
          {
            messageId: 'recordWrapper',
          },
        ],
        output: "import { Record } from 'effect'; type Crates = { readonly [key: string]: number };",
      },
      {
        code: "import { Record as Dict } from 'effect'; type Crates = Dict.ReadonlyRecord<'a' | 'b', number>;",
        errors: [
          {
            messageId: 'recordWrapper',
          },
        ],
        output: "import { Record as Dict } from 'effect'; type Crates = { readonly [Key in 'a' | 'b']: number };",
      },
      {
        code: "import type { Record } from 'effect'; type Crates = Record.ReadonlyRecord<string, number>;",
        errors: [
          {
            messageId: 'recordWrapper',
          },
        ],
        output: "import type { Record } from 'effect'; type Crates = { readonly [key: string]: number };",
      },
      {
        code: "import { ReadonlyRecord } from 'effect/Record'; type Crates = ReadonlyRecord<string, number>;",
        errors: [
          {
            messageId: 'recordWrapper',
          },
        ],
        output: "import { ReadonlyRecord } from 'effect/Record'; type Crates = { readonly [key: string]: number };",
      },
    ],
    valid: [
      'type Crates = { readonly [key: string]: number };',
      'type Crates = { readonly [Key in string]: number };',
      "type Crates = { readonly [Key in 'a' | 'b']: number };",
      'type Record<K, V> = { readonly key: K; readonly value: V }; type Crates = Record<string, number>;',
      'type Crates<Record> = Record;',
      "import type { Record } from './record.ts'; type Crates = Record<string, number>;",
      "import { Record } from 'other'; type Crates = Record.ReadonlyRecord<string, number>;",
      'type Crates = Studio.Record<string, number>;',
      'declare global { interface Window { crates: Record<string, string> } }',
    ],
  });
});
