import { Predicate, Result, Schema } from 'effect';

import { Generation } from '@/features/generations/model/generation';
import { GenerationGroup } from '@/features/generations/model/generation-group';
import { ValidationError } from '@/shared/model/domain-errors';
import { withWireRef } from '@/shared/model/identity';

/**
 * Any stored job: a generation group or an individual generation, told apart by the group's `kind`, with its draft and
 * request ids under their wire names.
 */
export const GenerationRecordSchema = Schema.Union([withWireRef(GenerationGroup), withWireRef(Generation)]);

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

  return isGenerationGroup(record) || Predicate.isUndefined(record.batch_id);
};

/**
 * Fails unless the record is an individual generation, so group records stay behind the bulk tools.
 */
export const requireSingleGeneration = (record: GenerationRecord): Result.Result<Generation, ValidationError> => {
  if (isGenerationGroup(record)) {
    return Result.fail(ValidationError.make({ message: 'Use the bulk tools for this generation group' }));
  }

  return Result.succeed(record);
};

/**
 * Fails unless the record is a generation group, so individual records stay behind the single-image tools.
 */
export const requireGenerationGroup = (record: GenerationRecord): Result.Result<GenerationGroup, ValidationError> => {
  if (!isGenerationGroup(record)) {
    return Result.fail(ValidationError.make({ message: 'This request ID belongs to an individual generation' }));
  }

  return Result.succeed(record);
};
