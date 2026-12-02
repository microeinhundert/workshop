import { type DateTime, Predicate, Result, Schema } from 'effect';

import { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Any stored job: a generation group or an individual generation, told apart by the group's `kind`.
 */
export const GenerationRecordSchema = Schema.Union([GenerationGroup, Generation]);

/**
 * Any stored job: a generation group or an individual generation.
 */
export type GenerationRecord = typeof GenerationRecordSchema.Type;

/**
 * Whether a stored job is a generation group rather than an individual generation.
 */
const isGenerationGroup = Schema.is(GenerationGroup);

/**
 * Whether a stored job is an individual generation.
 */
export const isSingleGeneration = Schema.is(Generation);

/**
 * Whether a record belongs in listings: tombstones are hidden, and so are group members, which show through their
 * group.
 */
export const isListedRecord = (record: GenerationRecord) => {
  if (record.isDeleted) {
    return false;
  }

  return isGenerationGroup(record) || Predicate.isUndefined(record.groupId);
};

/**
 * The record as it stands at a time: an individual generation whose submission lost its outcome is uncertain
 * (`Generation.abandoned`), and any other record stands as stored.
 */
export const standingRecord = (record: GenerationRecord, now: DateTime.Utc): GenerationRecord => {
  if (isGenerationGroup(record)) {
    return record;
  }

  return record.abandoned(now);
};

/**
 * Fails unless the record is an individual generation, so group records stay behind the group tools.
 */
export const requireSingleGeneration = (record: GenerationRecord): Result.Result<Generation, ValidationError> => {
  if (isGenerationGroup(record)) {
    return Result.fail(
      ValidationError.make({
        message: 'Use the group tools for this generation group',
      }),
    );
  }

  return Result.succeed(record);
};

/**
 * Fails unless the record is a generation group, so individual records stay behind the single-image tools.
 */
export const requireGenerationGroup = (record: GenerationRecord): Result.Result<GenerationGroup, ValidationError> => {
  if (!isGenerationGroup(record)) {
    return Result.fail(
      ValidationError.make({
        message: 'This request ID belongs to an individual generation',
      }),
    );
  }

  return Result.succeed(record);
};
