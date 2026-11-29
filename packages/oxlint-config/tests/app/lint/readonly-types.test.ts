import { describe } from '@effect/vitest';

import { readonlyTypes } from '#src/app/lint/readonly-types.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

describe('studio/readonly-types', () => {
  describe('accepts readonly members, arrays and tuples', () => {
    ruleTester.run('studio/readonly-types', readonlyTypes, {
      invalid: [],
      valid: [
        'interface Point { readonly x: number; readonly [key: string]: number; method(): void }',
        'type Pair = { readonly first: string };',
        'type Names = readonly string[];',
        'type Names = ReadonlyArray<string>;',
        'type Entry = readonly [string, number];',
        'type Matrix = readonly (readonly number[])[];',
        'class Counter { [key: string]: number; count = 0 }',
      ],
    });
  });

  describe('exempts ambient module declarations', () => {
    ruleTester.run('studio/readonly-types', readonlyTypes, {
      invalid: [],
      valid: ["declare module 'studio:assets' { export const names: string[]; interface Asset { url: string } }", 'declare global { interface Window { studio: string[] } }'],
    });
  });

  describe('inserts readonly into interface and type literal members', () => {
    ruleTester.run('studio/readonly-types', readonlyTypes, {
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
    ruleTester.run('studio/readonly-types', readonlyTypes, {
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
              data: {
                replacement: 'ReadonlyArray',
              },
              messageId: 'readonlyCollection',
            },
          ],
          output: 'type Names = ReadonlyArray<string>;',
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
    ruleTester.run('studio/readonly-types', readonlyTypes, {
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
