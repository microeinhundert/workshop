import { describe } from '@effect/vitest';

import { readonlyTypes } from '#src/app/lint/readonly-types.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

describe('studio/readonly-types array wrappers', () => {
  ruleTester.run('studio/readonly-types', readonlyTypes, {
    invalid: [
      {
        code: 'type Crates = ReadonlyArray<string>;',
        errors: [
          {
            messageId: 'arrayWrapper',
          },
        ],
        output: 'type Crates = readonly string[];',
      },
      {
        code: 'type Crates = (ReadonlyArray<string>);',
        errors: [
          {
            messageId: 'arrayWrapper',
          },
        ],
        output: 'type Crates = (readonly string[]);',
      },
      {
        code: 'type Crates = ReadonlyArray<string | number>;',
        errors: [
          {
            messageId: 'arrayWrapper',
          },
        ],
        output: 'type Crates = readonly (string | number)[];',
      },
      {
        code: 'type Crates = ReadonlyArray<ReadonlyArray<string>>;',
        errors: [
          {
            messageId: 'arrayWrapper',
          },
          {
            messageId: 'arrayWrapper',
          },
        ],
        output: 'type Crates = readonly ReadonlyArray<string>[];',
      },
      {
        code: 'type Crates = ReadonlyArray<string>[];',
        errors: 2,
        output: 'type Crates = readonly ReadonlyArray<string>[];',
      },
      {
        code: 'type Crates = globalThis.ReadonlyArray<string>;',
        errors: [
          {
            messageId: 'arrayWrapper',
          },
        ],
        output: 'type Crates = readonly string[];',
      },
      {
        code: "import { Array as Seq } from 'effect'; type Crates = Seq.NonEmptyReadonlyArray<string>;",
        errors: [
          {
            messageId: 'nonEmptyWrapper',
          },
        ],
        output: "import { Array as Seq } from 'effect'; type Crates = readonly [string, ...string[]];",
      },
      {
        code: "import { Array } from 'effect'; type Crates = Array.NonEmptyReadonlyArray<string | number>[];",
        errors: [
          {
            messageId: 'readonlySequence',
          },
          {
            messageId: 'nonEmptyWrapper',
          },
        ],
        output: "import { Array } from 'effect'; type Crates = readonly Array.NonEmptyReadonlyArray<string | number>[];",
      },
      {
        code: "import * as Seq from 'effect/Array'; type Crates = Seq.NonEmptyReadonlyArray<string>;",
        errors: [
          {
            messageId: 'nonEmptyWrapper',
          },
        ],
        output: "import * as Seq from 'effect/Array'; type Crates = readonly [string, ...string[]];",
      },
    ],
    valid: [
      'type Crates = readonly string[];',
      'type Crates = readonly [string, ...string[]];',
      'type ReadonlyArray<T> = { readonly value: T }; type Crates = ReadonlyArray<string>;',
      "import { Array } from 'other'; type Crates = Array.NonEmptyReadonlyArray<string>;",
    ],
  });
});
