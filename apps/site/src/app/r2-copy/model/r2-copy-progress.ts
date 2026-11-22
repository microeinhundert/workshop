import { Array, Option, Schema, Struct } from 'effect';

import { COPIED_RECORD, type CopiedRecord, type RecordCopy } from '#src/app/r2-copy/model/record-copy.ts';
import { isSingleGeneration } from '#src/features/generations/model/generation-record.ts';

/**
 * How many records of each type the copy has written to the database.
 */
export const CopiedCountsSchema = Schema.Struct({
  credentials: Schema.Int,
  drafts: Schema.Int,
  generations: Schema.Int,
  groups: Schema.Int,
  previewDimensions: Schema.Int,
});

/**
 * How many records of each type the copy has written to the database.
 */
export type CopiedCounts = typeof CopiedCountsSchema.Type;

/**
 * One R2 record the copy could not convert, or converted only in part: its bucket key and why.
 */
export const UnconvertibleRecordSchema = Schema.Struct({
  key: Schema.String,
  reason: Schema.String,
});

/**
 * Where the copy of the R2 records stands, as `POST /admin/copy-r2` answers it: whether every page is copied, the
 * records copied so far by type and every record it could not convert or converted only in part.
 */
export const R2CopyProgressSchema = Schema.Struct({
  copied: CopiedCountsSchema,
  isDone: Schema.Boolean,
  unconvertible: Schema.Array(UnconvertibleRecordSchema),
});

/**
 * Where the copy of the R2 records stands.
 */
export type R2CopyProgress = typeof R2CopyProgressSchema.Type;

/**
 * The progress as the database keeps it: also the R2 listing cursor the next page continues after, absent before the
 * first page.
 */
export const StoredR2CopyProgressSchema = R2CopyProgressSchema.mapFields(
  Struct.assign({
    cursor: Schema.optionalKey(Schema.String),
  }),
);

/**
 * The progress as the database keeps it.
 */
export type StoredR2CopyProgress = typeof StoredR2CopyProgressSchema.Type;

/**
 * The progress of a copy that has not copied a page yet.
 */
export const STARTING_PROGRESS: StoredR2CopyProgress = {
  copied: {
    credentials: 0,
    drafts: 0,
    generations: 0,
    groups: 0,
    previewDimensions: 0,
  },
  isDone: false,
  unconvertible: [],
};

/**
 * The count a copied record adds to.
 */
const countedAs = COPIED_RECORD.$match({
  Credential: (): keyof CopiedCounts => {
    return 'credentials';
  },
  Draft: (): keyof CopiedCounts => {
    return 'drafts';
  },
  Job: ({ record }): keyof CopiedCounts => {
    if (isSingleGeneration(record)) {
      return 'generations';
    }

    return 'groups';
  },
  PreviewDimensions: (): keyof CopiedCounts => {
    return 'previewDimensions';
  },
});

/**
 * The counts with one more record of the copied record's type.
 */
const countRecord = (counts: CopiedCounts, record: CopiedRecord): CopiedCounts => {
  const type = countedAs(record);

  return {
    ...counts,
    [type]: counts[type] + 1,
  };
};

/**
 * The report entries of one record copy: one per issue.
 */
const reportedIssues = (copy: RecordCopy) => {
  return Array.map(copy.issues, (reason) => {
    return {
      key: copy.key,
      reason,
    };
  });
};

/**
 * The progress after a page: its records counted, its issues reported, and the cursor of the next page, or done when
 * the page was the last.
 */
export const advanceProgress = (progress: StoredR2CopyProgress, copies: readonly RecordCopy[], nextCursor: Option.Option<string>): StoredR2CopyProgress => {
  const copied = Array.reduce(Array.getSomes(Array.map(copies, Struct.get('copied'))), progress.copied, countRecord);
  const unconvertible = [...progress.unconvertible, ...Array.flatMap(copies, reportedIssues)];

  return Option.match(nextCursor, {
    onNone: (): StoredR2CopyProgress => {
      return {
        copied,
        isDone: true,
        unconvertible,
      };
    },
    onSome: (cursor): StoredR2CopyProgress => {
      return {
        copied,
        cursor,
        isDone: false,
        unconvertible,
      };
    },
  });
};

/**
 * The progress as the copy endpoint answers it, without the listing cursor.
 */
export const progressView = (progress: StoredR2CopyProgress): R2CopyProgress => {
  return Struct.omit(progress, ['cursor']);
};
