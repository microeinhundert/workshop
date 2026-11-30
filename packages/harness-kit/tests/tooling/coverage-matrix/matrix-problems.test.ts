import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { CoverageMatrixSchema } from '#tooling/coverage-matrix/coverage-matrix.ts';
import type { FingerprintedEntry } from '#tooling/coverage-matrix/inventory-cases.ts';
import { type DeclaredTests, declaredTestTitles, matrixProblems } from '#tooling/coverage-matrix/matrix-problems.ts';

/**
 * A matrix as its JSON file holds it.
 */
type EncodedMatrix = typeof CoverageMatrixSchema.Encoded;

/**
 * A row of an edge case as the matrix's JSON file holds it.
 */
type EncodedCaseRow = EncodedMatrix['entries'][number]['cases'][number];

/**
 * What proves a row, as the matrix's JSON file holds it.
 */
type EncodedCoverage = NonNullable<EncodedCaseRow['coverage']>;

/**
 * Reads a matrix written as a plain value.
 */
const decodeMatrix = Schema.decodeUnknownEffect(CoverageMatrixSchema);

/**
 * An inventory of one entry with two edge cases.
 */
const INVENTORY: readonly FingerprintedEntry[] = [
  {
    cases: [
      {
        fingerprint: 'c00000000001',
        text: 'A shared branch blocks.',
      },
      {
        fingerprint: 'c00000000002',
        text: 'A detached HEAD passes.',
      },
    ],
    fingerprint: 'a00000000001',
    heading: 'guard-one.sh',
    inventory: '01-stand-in.md',
  },
];

/**
 * The one test file the matrices below map to, with the titles it declares.
 */
const DECLARED_TESTS: DeclaredTests = {
  'tests/features/guard/guard-one.test.ts': ['block a commit on a shared branch'],
};

/**
 * The first edge case of `INVENTORY`, proven by a test that exists.
 */
const PROVEN_CASE: EncodedCaseRow = {
  coverage: {
    tests: ['tests/features/guard/guard-one.test.ts > block a commit on a shared branch'],
  },
  fingerprint: 'c00000000001',
  id: 'stand-in/guard-one/1',
};

/**
 * The second edge case of `INVENTORY`, waived.
 */
const WAIVED_CASE: EncodedCaseRow = {
  coverage: {
    waived: 'A known gap of the reference harness.',
  },
  fingerprint: 'c00000000002',
  id: 'stand-in/guard-one/2',
};

/**
 * The entry of `INVENTORY` planned on a ticket of the spec.
 */
const PLANNED_ON_TICKET: EncodedCoverage = {
  planned: 655,
};

/**
 * The problems of a matrix with the one entry of `INVENTORY`, the given coverage on it and the given case rows, checked
 * against the given inventory.
 */
const problemsOf = Effect.fn('problemsOf')(function* (inventory: readonly FingerprintedEntry[], coverage: EncodedCoverage, cases: readonly EncodedCaseRow[]) {
  const matrix = yield* decodeMatrix({
    entries: [
      {
        cases,
        coverage,
        fingerprint: 'a00000000001',
        id: 'stand-in/guard-one',
        inventory: '01-stand-in.md',
      },
    ],
  });

  return matrixProblems(inventory, matrix, DECLARED_TESTS);
});

describe('Matrix problems', () => {
  it.effect('find nothing wrong with a matrix that proves, waives or plans every entry and edge case', () => {
    return Effect.gen(function* () {
      const problems = yield* problemsOf(INVENTORY, PLANNED_ON_TICKET, [PROVEN_CASE, WAIVED_CASE]);

      assert.deepStrictEqual(problems, []);
    });
  });

  it.effect('fail on an inventory entry or edge case with no id, and on a row that names none', () => {
    return Effect.gen(function* () {
      const renamed: EncodedCaseRow = {
        coverage: PLANNED_ON_TICKET,
        fingerprint: 'c00000000003',
        id: 'stand-in/guard-one/3',
      };

      const added: FingerprintedEntry = {
        cases: [],
        fingerprint: 'a00000000002',
        heading: 'guard-two.sh',
        inventory: '01-stand-in.md',
      };

      const problems = yield* problemsOf([...INVENTORY, added], PLANNED_ON_TICKET, [PROVEN_CASE, renamed]);

      assert.deepStrictEqual(problems, [
        'The edge case "A detached HEAD passes." (fingerprint c00000000002) of 01-stand-in.md "### guard-one.sh" (fingerprint a00000000001) has no id.',
        'The inventory entry 01-stand-in.md "### guard-two.sh" (fingerprint a00000000002) has no id.',
        'The id stand-in/guard-one/3 names the fingerprint c00000000003, which is no edge case of 01-stand-in.md "### guard-one.sh" (fingerprint a00000000001).',
      ]);
    });
  });

  it.effect('fail on an id that maps to no test, waiver or planned issue', () => {
    return Effect.gen(function* () {
      const unmapped: EncodedCaseRow = {
        fingerprint: 'c00000000002',
        id: 'stand-in/guard-one/2',
      };

      const problems = yield* problemsOf(INVENTORY, PLANNED_ON_TICKET, [PROVEN_CASE, unmapped]);

      assert.deepStrictEqual(problems, ['The id stand-in/guard-one/2 maps to no test, waiver or planned issue.']);
    });
  });

  it.effect('fail on a mapped test id whose title or file does not exist', () => {
    return Effect.gen(function* () {
      const unproven: EncodedCaseRow = {
        coverage: {
          tests: ['tests/features/guard/guard-one.test.ts > block a push to a shared branch', 'tests/features/guard/missing.test.ts > block a commit on a shared branch'],
        },
        fingerprint: 'c00000000001',
        id: 'stand-in/guard-one/1',
      };

      const problems = yield* problemsOf(INVENTORY, PLANNED_ON_TICKET, [unproven, WAIVED_CASE]);

      assert.deepStrictEqual(problems, [
        'The id stand-in/guard-one/1 maps to the test "tests/features/guard/guard-one.test.ts > block a push to a shared branch", which does not exist.',
        'The id stand-in/guard-one/1 maps to the test "tests/features/guard/missing.test.ts > block a commit on a shared branch", which does not exist.',
      ]);
    });
  });

  it.effect('fail on an id planned on an issue that is no ticket of the spec, and on an id used twice', () => {
    return Effect.gen(function* () {
      const twice: EncodedCaseRow = {
        coverage: PLANNED_ON_TICKET,
        fingerprint: 'c00000000002',
        id: 'stand-in/guard-one/2',
      };

      const onTheSpec: EncodedCoverage = {
        planned: 643,
      };

      const problems = yield* problemsOf(INVENTORY, onTheSpec, [PROVEN_CASE, WAIVED_CASE, twice]);

      assert.deepStrictEqual(problems, ['The id stand-in/guard-one/2 is used by more than one row.', 'The id stand-in/guard-one is planned on #643, which is no ticket of spec #643 (#645–#666, #706, #729).']);
    });
  });

  it.effect('fail to read a row that is both proven by tests and planned', () => {
    return Effect.gen(function* () {
      const both = {
        coverage: {
          planned: 655,
          tests: ['tests/features/guard/guard-one.test.ts > block a commit on a shared branch'],
        },
        fingerprint: 'c00000000001',
        id: 'stand-in/guard-one/1',
      };

      const failure = yield* Effect.flip(problemsOf(INVENTORY, PLANNED_ON_TICKET, [both, WAIVED_CASE]));

      assert.strictEqual(failure._tag, 'SchemaError');
    });
  });

  it('read the titles a test file declares, whatever the test function and quote', () => {
    const source = "it('a', () => {});\nit.effect(\"b\", () => {});\n  it.effect.each(rows)(`c`, () => {});\ntest('d')\nconst title = 'e';";

    assert.deepStrictEqual(declaredTestTitles(source), ['a', 'b', 'd']);
  });
});
