import { Predicate, Result, Schema } from 'effect';

import { BulkGeneration } from '@/features/generations/model/bulk-generation';
import { Generation } from '@/features/generations/model/generation';
import { ValidationError } from '@/shared/model/domain-errors';

/**
 * Any stored job: a generation group or an individual generation, told apart by the group's `kind`.
 */
export const GenerationRecordSchema = Schema.Union([BulkGeneration, Generation]);

/**
 * Any stored job: a generation group or an individual generation.
 */
export type GenerationRecord = typeof GenerationRecordSchema.Type;

/**
 * Whether a stored job is a generation group rather than an individual generation.
 */
export const isBulkGeneration = Schema.is(BulkGeneration);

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

  return isBulkGeneration(record) || Predicate.isUndefined(record.batch_id);
};

/**
 * Fails unless the record is an individual generation, so group records stay behind the bulk tools.
 */
export const requireSingleGeneration = (record: GenerationRecord): Result.Result<Generation, ValidationError> => {
  if (isBulkGeneration(record)) {
    return Result.fail(ValidationError.make({ message: 'Use the bulk tools for this generation group' }));
  }

  return Result.succeed(record);
};

/**
 * Fails unless the record is a generation group, so individual records stay behind the single-image tools.
 */
export const requireBulkGeneration = (record: GenerationRecord): Result.Result<BulkGeneration, ValidationError> => {
  if (!isBulkGeneration(record)) {
    return Result.fail(ValidationError.make({ message: 'This request ID belongs to an individual generation' }));
  }

  return Result.succeed(record);
};
