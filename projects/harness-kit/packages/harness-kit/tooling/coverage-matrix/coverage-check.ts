import { workspaceRoot } from '@microeinhundert/workspaces';
import { Array, Effect, FileSystem, Order, Path, pipe, Record, Result, Schema, String, Tuple } from 'effect';

import { type CoverageMatrix, decodeCoverageMatrix, PlannedCoverageSchema, TestsCoverageSchema } from './coverage-matrix.ts';
import { fingerprintEntry, inventoryEntries } from './inventory-cases.ts';
import { IssueStates } from './issue-states.ts';
import { matrixProblems, matrixRows, testFileOf } from './matrix-problems.ts';
import { declaredTestTitles } from './test-titles.ts';

/**
 * The coverage matrix, relative to the package.
 */
const MATRIX_FILE = 'tooling/coverage-matrix/coverage-matrix.json';

/**
 * The inventory of the reference harness, relative to the repository root.
 */
export const INVENTORY_DIRECTORY = 'projects/harness-kit/docs/reference-harness/inventory';

/**
 * How many issue states are read at once.
 */
const ISSUE_READS = 4;

/**
 * Whether a row's coverage is by tests.
 */
const isTestsCoverage = Schema.is(TestsCoverageSchema);

/**
 * Whether a row's coverage is planned on an issue.
 */
const isPlannedCoverage = Schema.is(PlannedCoverageSchema);

/**
 * The entries of every inventory file, the files in name order.
 */
const readInventory = Effect.fn('readInventory')(function* (directory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const names = yield* fileSystem.readDirectory(directory);
  const files = pipe(names, Array.filter(String.endsWith('.md')), Array.sort(Order.String));

  const entries = yield* Effect.forEach(
    files,
    (file) => {
      return Effect.map(fileSystem.readFileString(path.join(directory, file)), (text) => {
        return inventoryEntries(file, text);
      });
    },
    {
      concurrency: 1,
    },
  );

  return yield* Effect.forEach(Array.flatten(entries), fingerprintEntry, {
    concurrency: 'unbounded',
  });
});

/**
 * The test files the matrix maps its rows to, each once.
 */
const mappedTestFiles = (matrix: CoverageMatrix) => {
  return Array.dedupe(
    Array.flatMap(matrixRows(matrix), (row) => {
      if (!isTestsCoverage(row.coverage)) {
        return [];
      }

      return Array.map(row.coverage.tests, testFileOf);
    }),
  );
};

/**
 * The titles each test file the matrix maps to declares; a file that does not exist is left out.
 */
const readDeclaredTests = Effect.fn('readDeclaredTests')(function* (packageRoot: string, matrix: CoverageMatrix) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const existing = yield* Effect.filter(
    mappedTestFiles(matrix),
    (file) => {
      return fileSystem.exists(path.join(packageRoot, file));
    },
    {
      concurrency: 1,
    },
  );

  const declared = yield* Effect.forEach(
    existing,
    (file) => {
      return Effect.map(fileSystem.readFileString(path.join(packageRoot, file)), (source) => {
        return Tuple.make(file, declaredTestTitles(source));
      });
    },
    {
      concurrency: 1,
    },
  );

  return Record.fromEntries(declared);
});

/**
 * The rows of the matrix planned on an issue, by id and issue.
 */
const plannedRows = (matrix: CoverageMatrix) => {
  return Array.filterMap(matrixRows(matrix), (row) => {
    if (!isPlannedCoverage(row.coverage)) {
      return Result.failVoid;
    }

    return Result.succeed({
      id: row.id,
      issue: row.coverage.planned,
    });
  });
};

/**
 * A problem for every issue the matrix is planned on that is closed, with the ids still planned on it: a ticket that
 * closed without proving its rows by tests or waiving them.
 */
const closedIssueProblems = Effect.fn('closedIssueProblems')(function* (matrix: CoverageMatrix) {
  const issueStates = yield* IssueStates;
  const planned = plannedRows(matrix);

  const issues = Array.dedupe(
    Array.map(planned, (row) => {
      return row.issue;
    }),
  );

  const closed = yield* Effect.filter(
    issues,
    (issue) => {
      return Effect.map(issueStates.stateOf(issue), (state) => {
        return state === 'closed';
      });
    },
    {
      concurrency: ISSUE_READS,
    },
  );

  return Array.map(closed, (issue) => {
    const ids = Array.filterMap(planned, (row) => {
      if (row.issue !== issue) {
        return Result.failVoid;
      }

      return Result.succeed(row.id);
    });

    return `Issue #${issue} is closed, but these ids are still planned on it: ${Array.join(ids, ', ')}.`;
  });
});

/**
 * Everything wrong with the coverage matrix of the package at the given folder: what `matrixProblems` finds against the
 * inventory and the package's tests, and every closed issue rows are still planned on, as `IssueStates` reports it. The
 * inventory is read from the repository root above the folder (`workspaceRoot`), which fails with
 * `ManifestFolderMissing` outside a repository that declares its workspaces.
 */
export const coverageProblems = Effect.fn('coverageProblems')(function* (packageRoot: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const matrix = yield* Effect.flatMap(fileSystem.readFileString(path.join(packageRoot, MATRIX_FILE)), decodeCoverageMatrix);
  const root = yield* workspaceRoot(packageRoot);
  const inventory = yield* readInventory(path.join(root, INVENTORY_DIRECTORY));
  const declaredTests = yield* readDeclaredTests(packageRoot, matrix);
  const closedIssues = yield* closedIssueProblems(matrix);

  return [...matrixProblems(inventory, matrix, declaredTests), ...closedIssues];
});
