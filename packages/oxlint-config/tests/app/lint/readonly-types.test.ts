import { assert, describe, it } from '@effect/vitest';

import { readonlyTypes } from '#src/app/lint/readonly-types.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

describe('house/readonly-types', () => {
  it('describes itself as a suggestion', () => {
    assert.strictEqual(readonlyTypes.meta?.type, 'suggestion');
    assert.isString(readonlyTypes.meta?.docs?.description);
  });

  it('names the one dictionary shape that house/dictionary-type-alias also accepts, where it rejects a record wrapper', () => {
    assert.include(messageOf(readonlyTypes, 'recordWrapper'), 'a named dictionary is the alias `type Name<V> = { readonly [Key in string]: V }`, the one shape `house/dictionary-type-alias` also accepts');
  });

  describe('makes mapped types readonly', () => {
    ruleTester.run('house/readonly-types', readonlyTypes, {
      invalid: [
        {
          code: 'type Flags = { [K in Keys]: boolean };',
          errors: [
            {
              messageId: 'readonlyMember',
            },
          ],
          output: 'type Flags = { readonly [K in Keys]: boolean };',
        },
        {
          code: 'type Mutable<T> = { -readonly [K in keyof T]: T[K] };',
          errors: [
            {
              messageId: 'readonlyMember',
            },
          ],
          output: 'type Mutable<T> = { readonly [K in keyof T]: T[K] };',
        },
      ],
      valid: ['type Flags = { readonly [K in Keys]: boolean };', 'type Flags = { +readonly [K in Keys]?: boolean };'],
    });
  });

  describe('writes the field-less case of a tagged enum as a readonly mapped type over never', () => {
    ruleTester.run('house/readonly-types', readonlyTypes, {
      invalid: [
        {
          code: 'type Outcome = Data.TaggedEnum<{ readonly Written: Record<never, never> }>;',
          errors: [
            {
              messageId: 'recordWrapper',
            },
          ],
          output: 'type Outcome = Data.TaggedEnum<{ readonly Written: { readonly [Key in never]: never } }>;',
        },
      ],
      valid: ['type Outcome = Data.TaggedEnum<{ readonly Deleted: { readonly id: string }; readonly Written: { readonly [Key in never]: never } }>;'],
    });
  });

  describe('names the read-only collection through globalThis and as an interface base', () => {
    ruleTester.run('house/readonly-types', readonlyTypes, {
      invalid: [
        {
          code: 'type Names = globalThis.Array<string>;',
          errors: [
            {
              messageId: 'arrayWrapper',
            },
          ],
          output: 'type Names = readonly string[];',
        },
        {
          code: 'interface Names extends Array<string> { readonly first: string }',
          errors: [
            {
              data: {
                replacement: 'ReadonlyArray',
              },
              messageId: 'readonlyCollection',
            },
          ],
          output: 'interface Names extends ReadonlyArray<string> { readonly first: string }',
        },
      ],
      valid: ['interface Names extends ReadonlyArray<string> {}', 'type Names = Atlas.Array<string>;', 'interface Array<T> {}\ninterface Names extends Array<string> {}'],
    });
  });

  describe('accepts readonly members, arrays and tuples', () => {
    ruleTester.run('house/readonly-types', readonlyTypes, {
      invalid: [],
      valid: [
        'interface Point { readonly x: number; readonly [key: string]: number; method(): void }',
        'type Pair = { readonly first: string };',
        'type Names = readonly string[];',
        'type Entry = readonly [string, number];',
        'type Matrix = readonly (readonly number[])[];',
        'class Counter { [key: string]: number; count = 0 }',
      ],
    });
  });

  describe('exempts ambient module declarations', () => {
    ruleTester.run('house/readonly-types', readonlyTypes, {
      invalid: [],
      valid: ["declare module 'atlas:assets' { export const names: string[]; interface Asset { url: string } }", 'declare global { interface Window { atlas: string[] } }'],
    });
  });

  describe('inserts readonly into interface and type literal members', () => {
    ruleTester.run('house/readonly-types', readonlyTypes, {
      invalid: [
        {
          code: 'interface Point { x: number; y?: number }',
          errors: 2,
          output: 'interface Point { readonly x: number; readonly y?: number }',
        },
        {
          code: 'type Lookup = { [key: string]: number };',
          errors: [
            {
              messageId: 'readonlyMember',
            },
          ],
          output: 'type Lookup = { readonly [key: string]: number };',
        },
      ],
      valid: [],
    });
  });

  describe('makes array and tuple types readonly', () => {
    ruleTester.run('house/readonly-types', readonlyTypes, {
      invalid: [
        {
          code: 'type Names = string[];',
          errors: [
            {
              messageId: 'readonlySequence',
            },
          ],
          output: 'type Names = readonly string[];',
        },
        {
          code: 'type Names = Array<string>;',
          errors: [
            {
              messageId: 'arrayWrapper',
            },
          ],
          output: 'type Names = readonly string[];',
        },
        {
          code: 'type Entry = [string, number];',
          errors: [
            {
              messageId: 'readonlySequence',
            },
          ],
          output: 'type Entry = readonly [string, number];',
        },
        {
          code: 'const sum = (values: number[]) => values;',
          errors: 1,
          output: 'const sum = (values: readonly number[]) => values;',
        },
        {
          code: 'type Rows = readonly number[][];',
          errors: 1,
          output: 'type Rows = readonly (readonly number[])[];',
        },
      ],
      valid: [],
    });
  });

  describe('makes map and set types readonly', () => {
    ruleTester.run('house/readonly-types', readonlyTypes, {
      invalid: [
        {
          code: 'type Index = Map<string, number>;',
          errors: [
            {
              data: {
                replacement: 'ReadonlyMap',
              },
              messageId: 'readonlyCollection',
            },
          ],
          output: 'type Index = ReadonlyMap<string, number>;',
        },
        {
          code: 'const count = (tags: Set<string>) => tags.size;',
          errors: [
            {
              data: {
                replacement: 'ReadonlySet',
              },
              messageId: 'readonlyCollection',
            },
          ],
          output: 'const count = (tags: ReadonlySet<string>) => tags.size;',
        },
      ],
      valid: [
        'type Index = ReadonlyMap<string, number>; type Tags = ReadonlySet<string>; type Cache = WeakMap<object, string>;',
        "import type { Map } from './map.ts'; type Index = Map<string, number>;",
        'interface Set<T> { readonly members: readonly T[] } type Tags = Set<string>;',
        'type Lookup<Map> = Map;',
        'const index = new Map<string, number>();',
      ],
    });
  });
});
