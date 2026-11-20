import { describe } from 'vite-plus/test';

import { ruleTester } from '#tests/helpers/rule-tester.ts';
import { readonlyTypes } from '#tooling/lint/rules/readonly-types.ts';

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
        { code: 'interface Point { x: number; y?: number }', errors: 2, output: 'interface Point { readonly x: number; readonly y?: number }' },
        { code: 'type Lookup = { [key: string]: number };', errors: [{ messageId: 'readonlyMember' }], output: 'type Lookup = { readonly [key: string]: number };' },
      ],
      valid: [],
    });
  });

  describe('makes array and tuple types readonly', () => {
    ruleTester.run('studio/readonly-types', readonlyTypes, {
      invalid: [
        { code: 'type Names = string[];', errors: [{ messageId: 'readonlySequence' }], output: 'type Names = readonly string[];' },
        { code: 'type Names = Array<string>;', errors: [{ messageId: 'readonlySequence' }], output: 'type Names = ReadonlyArray<string>;' },
        { code: 'type Entry = [string, number];', errors: [{ messageId: 'readonlySequence' }], output: 'type Entry = readonly [string, number];' },
        { code: 'const sum = (values: number[]) => values;', errors: 1, output: 'const sum = (values: readonly number[]) => values;' },
        { code: 'type Rows = readonly number[][];', errors: 1, output: 'type Rows = readonly (readonly number[])[];' },
      ],
      valid: [],
    });
  });
});
