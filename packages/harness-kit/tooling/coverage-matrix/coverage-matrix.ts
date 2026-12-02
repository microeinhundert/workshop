import { Schema } from 'effect';

/**
 * The stable id of a row of the coverage matrix: `<inventory>/<entry>` for an inventory entry, `<inventory>/<entry>/<n>`
 * for its n-th edge case. An id is never reused for another row.
 */
export const CoverageIdSchema = Schema.NonEmptyString.pipe(Schema.brand('CoverageId'));

/**
 * The id of a test of this package: its file, relative to the package, and its own title, as `<file> > <title>`.
 */
export const TestIdSchema = Schema.NonEmptyString.pipe(Schema.brand('TestId'));

/**
 * A test id: `<test file> > <test title>`, the file relative to this package (`../shell-syntax/tests/…` for a sibling).
 */
export type TestId = typeof TestIdSchema.Type;

/**
 * A row proven by tests of this package.
 */
export const TestsCoverageSchema = Schema.Struct({
  tests: Schema.NonEmptyArray(TestIdSchema),
});

/**
 * A row harness-kit does not reproduce, with the reason: a known gap of the reference harness (`spec.md` §8) or work out
 * of scope, such as the §5 recipes.
 */
export const WaivedCoverageSchema = Schema.Struct({
  waived: Schema.NonEmptyString,
});

/**
 * A row the open issue of the given number, a ticket of spec #643, will cover.
 */
export const PlannedCoverageSchema = Schema.Struct({
  planned: Schema.Int,
});

/**
 * What proves a row: the tests that cover it, the reason it is waived, or the open issue of spec #643 that will cover it;
 * exactly one of them, so a row that is both tested and planned fails to decode.
 */
export const CoverageSchema = Schema.Union([TestsCoverageSchema, WaivedCoverageSchema, PlannedCoverageSchema], {
  mode: 'oneOf',
});

/**
 * What proves a row of the matrix.
 */
export type Coverage = typeof CoverageSchema.Type;

/**
 * The fingerprint of an inventory heading or edge case, as `fingerprintOf` computes it.
 */
const FingerprintSchema = Schema.String.check(Schema.isPattern(/^[0-9a-f]{12}$/u));

/**
 * A row of the matrix for one edge case of an inventory entry, named by the fingerprint of the path of list items that
 * leads to it, as `inventoryEntries` reads it.
 */
const CaseRowSchema = Schema.Struct({
  coverage: Schema.optionalKey(CoverageSchema),
  fingerprint: FingerprintSchema,
  id: CoverageIdSchema,
});

/**
 * A row of the matrix for an edge case.
 */
export type CaseRow = typeof CaseRowSchema.Type;

/**
 * A row of the matrix for one inventory entry, named by its file and the fingerprint of its heading, with the rows of
 * its edge cases.
 */
const EntryRowSchema = Schema.Struct({
  cases: Schema.Array(CaseRowSchema),
  coverage: Schema.optionalKey(CoverageSchema),
  fingerprint: FingerprintSchema,
  id: CoverageIdSchema,
  inventory: Schema.String,
});

/**
 * A row of the matrix for an inventory entry.
 */
export type EntryRow = typeof EntryRowSchema.Type;

/**
 * The coverage matrix of the reference harness (`tooling/coverage-matrix/coverage-matrix.json`): a row for every entry of
 * `projects/harness-kit/docs/reference-harness/inventory/` and for every edge case its tests prove.
 */
export const CoverageMatrixSchema = Schema.Struct({
  entries: Schema.Array(EntryRowSchema),
});

/**
 * The coverage matrix of the reference harness.
 */
export type CoverageMatrix = typeof CoverageMatrixSchema.Type;

/**
 * Reads the coverage matrix from its JSON text.
 */
export const decodeCoverageMatrix = Schema.decodeEffect(Schema.fromJsonString(CoverageMatrixSchema));
