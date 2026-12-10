import { Array, Order, pipe, Record, Schema, Struct, Tuple } from 'effect';

import type { Violation } from '#src/features/check/model/check.ts';

/**
 * The Violations a repository is known to have, by the id of the entry whose Check finds them, each a subject: what a
 * run compares the Violations it finds with, so that a repository adopts the checks with the Violations it already has.
 */
export const BaselineSchema = Schema.Record(Schema.String, Schema.Array(Schema.String)).annotate({
  description: 'The subjects of the Violations the repository is known to have, by the id of the entry whose Check finds them.',
  examples: [
    {
      'broken-link': ['docs/guide.md -> setup.md'],
    },
  ],
});

/**
 * The Violations a repository is known to have.
 */
export type Baseline = typeof BaselineSchema.Type;

/**
 * One subject the baseline records under an entry's id.
 */
export const BaselineEntrySchema = Schema.Struct({
  entry: Schema.String.annotate({
    description: 'The id of the entry the baseline records the subject under.',
  }),
  subject: Schema.String.annotate({
    description: 'The subject of the recorded Violation.',
  }),
});

/**
 * One subject the baseline records under an entry's id.
 */
export type BaselineEntry = typeof BaselineEntrySchema.Type;

/**
 * The baseline's entries, by id in its order, each id's subjects in theirs.
 */
export const baselineEntries = (baseline: Baseline): readonly BaselineEntry[] => {
  return Array.flatMap(Record.toEntries(baseline), ([entry, subjects]) => {
    return Array.map(subjects, (subject) => {
      return {
        entry,
        subject,
      };
    });
  });
};

/**
 * Whether the baseline entry records the given entry's subject.
 */
const sameEntry = (left: BaselineEntry, right: BaselineEntry) => {
  return left.entry === right.entry && left.subject === right.subject;
};

/**
 * Whether one of the baseline's entries records the Violation.
 */
const isRecorded = (entries: readonly BaselineEntry[], violation: Violation) => {
  return Array.some(entries, (entry) => {
    return sameEntry(entry, violation);
  });
};

/**
 * The baseline of a list of Violations: the subjects of each entry, sorted and each once, under the ids sorted.
 */
export const baselineOf = (violations: readonly Violation[]): Baseline => {
  const ids = pipe(
    violations,
    Array.map((violation): string => {
      return violation.entry;
    }),
    Array.dedupe,
    Array.sort(Order.String),
  );

  return Record.fromEntries(
    Array.map(ids, (id) => {
      const subjects = pipe(
        Array.filter(violations, (violation) => {
          return violation.entry === id;
        }),
        Array.map((violation) => {
          return violation.subject;
        }),
        Array.dedupe,
        Array.sort(Order.String),
      );

      return Tuple.make(id, subjects);
    }),
  );
};

/**
 * The part of a baseline that records the given ids.
 */
export const baselineOfIds = (baseline: Baseline, ids: readonly string[]): Baseline => {
  return Record.filter(baseline, (_subjects, id) => {
    return Array.contains(ids, id);
  });
};

/**
 * The baseline once the given ids are recorded anew from the Violations their Checks find: the other ids' entries kept
 * as they are, every id sorted.
 */
export const rerecordedBaseline = (old: Baseline, ids: readonly string[], violations: readonly Violation[]): Baseline => {
  const kept = Record.filter(old, (_subjects, id) => {
    return !Array.contains(ids, id);
  });

  const entries = Record.toEntries(Struct.assign(kept, baselineOf(violations)));

  return Record.fromEntries(
    Array.sortWith(
      entries,
      ([id]) => {
        return id;
      },
      Order.String,
    ),
  );
};

/**
 * How the Violations a run finds compare with the baseline.
 */
export interface BaselineComparison {
  /**
   * The Violations the baseline does not record, which fail the run.
   */
  readonly newViolations: readonly Violation[];
  /**
   * The baseline's entries that no Violation matches any more, which the baseline has to drop.
   */
  readonly staleEntries: readonly BaselineEntry[];
}

/**
 * The Violations a run finds against the baseline.
 */
export const compareWithBaseline = (violations: readonly Violation[], baseline: Baseline): BaselineComparison => {
  const recorded = baselineEntries(baseline);

  return {
    newViolations: Array.filter(violations, (violation) => {
      return !isRecorded(recorded, violation);
    }),
    staleEntries: Array.filter(recorded, (entry) => {
      return !Array.some(violations, (violation) => {
        return sameEntry(entry, violation);
      });
    }),
  };
};

/**
 * How many entries a new baseline adds to an old one and removes from it.
 */
export interface BaselineChange {
  /**
   * The entries the new baseline records and the old one does not.
   */
  readonly added: number;
  /**
   * The entries the old baseline records and the new one does not.
   */
  readonly removed: number;
}

/**
 * The entries of the first list the second lacks.
 */
const missingFrom = (entries: readonly BaselineEntry[], other: readonly BaselineEntry[]) => {
  return Array.filter(entries, (entry) => {
    return !Array.some(other, (otherEntry) => {
      return sameEntry(entry, otherEntry);
    });
  });
};

/**
 * How many entries the new baseline adds to the old one and removes from it.
 */
export const baselineChange = (old: Baseline, updated: Baseline): BaselineChange => {
  const oldEntries = baselineEntries(old);
  const updatedEntries = baselineEntries(updated);

  return {
    added: missingFrom(updatedEntries, oldEntries).length,
    removed: missingFrom(oldEntries, updatedEntries).length,
  };
};
