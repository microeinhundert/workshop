import { Array, Order, pipe, Record, Schema, Tuple } from 'effect';

import type { Check, Violation } from '#src/features/structure/model/violation.ts';

/**
 * The violations the repository is known to have, by check, each a subject: the record the checks compare against, so
 * that the restructuring lands in steps while the gates stay green.
 */
export const RecordedViolationsSchema = Schema.Record(Schema.String, Schema.Array(Schema.String));

/**
 * The violations the repository is known to have, by check.
 */
export type RecordedViolations = typeof RecordedViolationsSchema.Type;

/**
 * How the current violations compare with the record: those it does not hold, which fail the check, and the recorded
 * subjects that no longer occur, which the record has to drop.
 */
export interface Comparison {
  readonly stale: readonly string[];
  readonly unrecorded: readonly Violation[];
}

/**
 * The key a violation is recorded under: its check and its subject.
 */
const keyOf = (check: string, subject: string): string => {
  return `${check}: ${subject}`;
};

/**
 * The subjects of one check's violations, sorted and each once.
 */
const subjectsOf = (violations: readonly Violation[], check: Check): readonly string[] => {
  return pipe(
    violations,
    Array.flatMap((violation) => {
      if (violation.check !== check) {
        return [];
      }

      return [violation.subject];
    }),
    Array.dedupe,
    Array.sort(Order.String),
  );
};

/**
 * The record of a list of violations: the subjects of each check, sorted, under the checks sorted by name.
 */
export const recordOf = (violations: readonly Violation[]): RecordedViolations => {
  const checks = pipe(
    violations,
    Array.map(({ check }) => {
      return check;
    }),
    Array.dedupe,
    Array.sort(Order.String),
  );

  return Record.fromEntries(
    Array.map(checks, (check) => {
      return Tuple.make(check, subjectsOf(violations, check));
    }),
  );
};

/**
 * What a comparison says before its lines: what to do about the new violations.
 */
const UNRECORDED_HEADING = 'new violations: fix them where the message says';

/**
 * What a comparison says before its lines: what to do about the stale subjects.
 */
const STALE_HEADING = 'recorded violations that no longer occur: run `npm run record` in packages/workspace-checks and commit the shorter record';

/**
 * A heading and its lines, each indented, or nothing when there are no lines.
 */
const section = (heading: string, lines: readonly string[]): readonly string[] => {
  if (Array.isReadonlyArrayEmpty(lines)) {
    return [];
  }

  return [
    heading,
    ...Array.map(lines, (line) => {
      return `  ${line}`;
    }),
  ];
};

/**
 * Every finding of a comparison on a line of its own: each new violation's check and message, then each stale subject,
 * under what to do about them, so the assertion of the repository's test names them all however many there are (an
 * array's diff shows only its length past a few items).
 */
export const comparisonReport = (comparison: Comparison): string => {
  const unrecorded = Array.map(comparison.unrecorded, ({ check, message }) => {
    return `${check}: ${message}`;
  });

  return Array.join([...section(UNRECORDED_HEADING, unrecorded), ...section(STALE_HEADING, comparison.stale)], '\n');
};

/**
 * The current violations against the record.
 */
export const compareWithRecord = (violations: readonly Violation[], recorded: RecordedViolations): Comparison => {
  const recordedKeys = Array.flatMap(Record.toEntries(recorded), ([check, subjects]) => {
    return Array.map(subjects, (subject) => {
      return keyOf(check, subject);
    });
  });

  const currentKeys = Array.map(violations, ({ check, subject }) => {
    return keyOf(check, subject);
  });

  return {
    stale: Array.difference(recordedKeys, currentKeys),
    unrecorded: Array.filter(violations, ({ check, subject }) => {
      return !Array.contains(recordedKeys, keyOf(check, subject));
    }),
  };
};
