import { Array, Function, Match, Number, Option, pipe, Predicate, Result, Schema, String } from 'effect';

import { type CaseRow, type Coverage, type CoverageMatrix, type EntryRow, PlannedCoverageSchema, type TestId, TestsCoverageSchema } from './coverage-matrix.ts';
import type { FingerprintedEntry } from './inventory-cases.ts';

/**
 * The titles of the tests each test file of the package declares, by the file's path relative to the package. A file
 * that does not exist has no key.
 */
export type DeclaredTests = {
  readonly [File in string]: readonly string[];
};

/**
 * The tickets of spec #643 a row may be planned on: the v1 issues #645 to #666, and the ones filed for v1 since
 * (`added`): #706, the tracker command line, and #729, the comments of `tracker show`.
 */
export const PLANNED_TICKETS = {
  added: [706, 729],
  first: 645,
  last: 666,
};

/**
 * Separates a test id's file from its title.
 */
const TEST_ID_SEPARATOR = ' > ';

/**
 * A test declared in a test file: `it(…)`, `it.effect(…)`, `test(…)` and the like, with its title as a string literal.
 */
const TEST_DECLARATION = /\b(?:it|test)(?:\.\w+)*\(\s*(?<quote>['"`])(?<title>(?:\\.|(?!\k<quote>)[^\\])*)\k<quote>/gu;

/**
 * A row of the matrix, an entry's or an edge case's, by its id and what proves it.
 */
type MatrixRow = Pick<CaseRow, 'coverage' | 'id'>;

/**
 * The titles of the tests a test file declares.
 */
export const declaredTestTitles = (source: string): readonly string[] => {
  return pipe(
    source,
    String.matchAll(TEST_DECLARATION),
    Array.fromIterable,
    Array.filterMap((match) => {
      return Result.fromNullishOr(match.groups?.title, Function.constVoid);
    }),
  );
};

/**
 * The file a test id names, relative to the package.
 */
export const testFileOf = (test: TestId) => {
  return Array.headNonEmpty(String.split(test, TEST_ID_SEPARATOR));
};

/**
 * How the problems name an inventory entry.
 */
const entryName = (entry: FingerprintedEntry) => {
  return `${entry.inventory} "### ${entry.heading}" (fingerprint ${entry.fingerprint})`;
};

/**
 * Whether an inventory entry and a row of the matrix name the same entry: the same file and the fingerprint of the same
 * heading.
 */
const isSameEntry = (entry: FingerprintedEntry, row: EntryRow) => {
  return row.inventory === entry.inventory && row.fingerprint === entry.fingerprint;
};

/**
 * The inventory entries and edge cases no row of the matrix gives an id.
 */
const unmappedInventory = (inventory: readonly FingerprintedEntry[], matrix: CoverageMatrix) => {
  return Array.flatMap(inventory, (entry) => {
    return Option.match(
      Array.findFirst(matrix.entries, (row) => {
        return isSameEntry(entry, row);
      }),
      {
        onNone: () => {
          return [`The inventory entry ${entryName(entry)} has no id.`];
        },
        onSome: (row) => {
          const known = Array.map(row.cases, (caseRow) => {
            return caseRow.fingerprint;
          });

          return Array.filterMap(entry.cases, (edgeCase) => {
            if (Array.contains(known, edgeCase.fingerprint)) {
              return Result.failVoid;
            }

            return Result.succeed(`The edge case "${edgeCase.text}" (fingerprint ${edgeCase.fingerprint}) of ${entryName(entry)} has no id.`);
          });
        },
      },
    );
  });
};

/**
 * The rows of the matrix that name no inventory entry or no edge case of their entry.
 */
const staleRows = (inventory: readonly FingerprintedEntry[], matrix: CoverageMatrix) => {
  return Array.flatMap(matrix.entries, (row) => {
    return Option.match(
      Array.findFirst(inventory, (entry) => {
        return isSameEntry(entry, row);
      }),
      {
        onNone: () => {
          return [`The id ${row.id} names the fingerprint ${row.fingerprint} in ${row.inventory}, which is no inventory entry.`];
        },
        onSome: (entry) => {
          const known = Array.map(entry.cases, (edgeCase) => {
            return edgeCase.fingerprint;
          });

          return Array.filterMap(row.cases, (caseRow) => {
            if (Array.contains(known, caseRow.fingerprint)) {
              return Result.failVoid;
            }

            return Result.succeed(`The id ${caseRow.id} names the fingerprint ${caseRow.fingerprint}, which is no edge case of ${entryName(entry)}.`);
          });
        },
      },
    );
  });
};

/**
 * Every row of the matrix: each entry's, then its edge cases'.
 */
export const matrixRows = (matrix: CoverageMatrix): readonly MatrixRow[] => {
  return Array.flatMap(matrix.entries, (row: EntryRow) => {
    return Array.prepend(row.cases, row);
  });
};

/**
 * The ids more than one row of the matrix uses.
 */
const duplicateIds = (matrix: CoverageMatrix) => {
  const ids = Array.map(matrixRows(matrix), (row) => {
    return row.id;
  });

  return Array.filterMap(Array.dedupe(ids), (id) => {
    const uses = Array.filter(ids, (other) => {
      return other === id;
    });

    if (Predicate.isTupleOf(uses, 1)) {
      return Result.failVoid;
    }

    return Result.succeed(`The id ${id} is used by more than one row.`);
  });
};

/**
 * The tests a row maps to that its test file does not declare, or whose file does not exist.
 */
const missingTests = (row: MatrixRow, tests: readonly TestId[], declaredTests: DeclaredTests) => {
  return Array.filterMap(tests, (test) => {
    const title = pipe(test, String.split(TEST_ID_SEPARATOR), Array.drop(1), Array.join(TEST_ID_SEPARATOR));

    if (Array.contains(declaredTests[testFileOf(test)] ?? [], title)) {
      return Result.failVoid;
    }

    return Result.succeed(`The id ${row.id} maps to the test "${test}", which does not exist.`);
  });
};

/**
 * Whether an issue is one of the tickets a row may be planned on.
 */
const isPlannedTicket = (issue: number) => {
  const inRange = Number.between(issue, {
    maximum: PLANNED_TICKETS.last,
    minimum: PLANNED_TICKETS.first,
  });

  return inRange || Array.contains(PLANNED_TICKETS.added, issue);
};

/**
 * What is wrong with what a row maps to: nothing, a test that does not exist, or an issue that is no ticket of the spec.
 */
const coverageProblems = (row: MatrixRow, declaredTests: DeclaredTests): readonly string[] => {
  return Match.value<Coverage | undefined>(row.coverage).pipe(
    Match.when(Predicate.isUndefined, () => {
      return [`The id ${row.id} maps to no test, waiver or planned issue.`];
    }),
    Match.when(Schema.is(TestsCoverageSchema), (coverage) => {
      return missingTests(row, coverage.tests, declaredTests);
    }),
    Match.when(Schema.is(PlannedCoverageSchema), (coverage) => {
      return Array.filter(
        [
          `The id ${row.id} is planned on #${coverage.planned}, which is no ticket of spec #643 (#${PLANNED_TICKETS.first}–#${PLANNED_TICKETS.last}, ${pipe(
            PLANNED_TICKETS.added,
            Array.map((added) => {
              return `#${added}`;
            }),
            Array.join(', '),
          )}).`,
        ],
        () => {
          return !isPlannedTicket(coverage.planned);
        },
      );
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * What is wrong with the coverage matrix, short of the state of the issues it is planned on: an inventory entry or edge
 * case with no id, a row that names none, an id used twice, and an id that maps to nothing, to a test that does not
 * exist or to an issue that is no ticket of the spec. No problem means the matrix is complete.
 */
export const matrixProblems = (inventory: readonly FingerprintedEntry[], matrix: CoverageMatrix, declaredTests: DeclaredTests): readonly string[] => {
  return [
    ...unmappedInventory(inventory, matrix),
    ...staleRows(inventory, matrix),
    ...duplicateIds(matrix),
    ...Array.flatMap(matrixRows(matrix), (row) => {
      return coverageProblems(row, declaredTests);
    }),
  ];
};
