import { Array, Predicate, Result, Schema, String } from 'effect';

import type { Choices, Outfit } from '@/features/drafts/model/composition-settings';
import { type ImageRole, ImageRoleSchema, type ReferenceSet } from '@/features/drafts/model/reference-set';
import { MissingReferenceError, ValidationError } from '@/shared/model/domain-errors';
import type { ImageReference } from '@/shared/model/images';

/**
 * Largest serialized size of the styling choices object.
 */
const MAX_CHOICES_LENGTH = 10_000;

/**
 * Most outfits a draft may describe.
 */
const MAX_OUTFITS = 6;

/**
 * Longest follow-up edit instruction accepted when branching a draft.
 */
const MAX_EDIT_INSTRUCTION_LENGTH = 20_000;

/**
 * Type guard for the roles an uploaded image can take.
 */
const isImageRole = Schema.is(ImageRoleSchema);

/**
 * Serializes styling choices to JSON text, failing when they cannot be represented as JSON.
 */
const encodeChoices = Schema.encodeResult(Schema.fromJsonString(Schema.Unknown));

/**
 * Validates a requested image role.
 */
export const requireImageRole = (role: string): Result.Result<ImageRole, ValidationError> => {
  if (!isImageRole(role)) {
    return Result.fail(ValidationError.make({ message: 'Invalid image role' }));
  }

  return Result.succeed(role);
};

/**
 * Fails with MissingReferenceError until both the scene and the person image are attached.
 */
export const requireReferencePair = ({ person, scene }: Pick<ReferenceSet, 'person' | 'scene'>): Result.Result<{ readonly person: ImageReference; readonly scene: ImageReference }, MissingReferenceError> => {
  if (Predicate.isNullish(scene) || Predicate.isNullish(person)) {
    return Result.fail(MissingReferenceError.make({ message: 'Add scene and person images first' }));
  }

  return Result.succeed({ person, scene });
};

/**
 * Fails while a draft still needs its prompt revised after its references changed.
 */
export const requireRevisedPrompt = (pending: boolean | undefined): Result.Result<void, ValidationError> => {
  if (pending === true) {
    return Result.fail(ValidationError.make({ message: 'Save the complete revised composition prompt before generating this fresh version' }));
  }

  return Result.void;
};

/**
 * Validates that styling choices serialize to JSON within the size limit.
 */
export const requireChoices = (choices: Choices) => {
  return Result.gen(function* () {
    const serialized = yield* Result.mapError(encodeChoices(choices), () => {
      return ValidationError.make({ message: 'Invalid choices' });
    });

    if (String.length(serialized) > MAX_CHOICES_LENGTH) {
      return yield* Result.fail(ValidationError.make({ message: 'Choices too long' }));
    }

    return choices;
  });
};

/**
 * Validates that outfits are a list within the outfit limit.
 */
export const requireOutfits = (outfits: readonly Outfit[]): Result.Result<readonly Outfit[], ValidationError> => {
  if (Array.length(outfits) > MAX_OUTFITS) {
    return Result.fail(ValidationError.make({ message: 'Invalid outfits' }));
  }

  return Result.succeed(outfits);
};

/**
 * Validates a follow-up edit instruction and returns it trimmed.
 */
export const requireEditInstruction = (instruction: string): Result.Result<string, ValidationError> => {
  const trimmed = String.trim(instruction);

  if (String.isEmpty(trimmed) || String.length(instruction) > MAX_EDIT_INSTRUCTION_LENGTH) {
    return Result.fail(ValidationError.make({ message: 'Provide the follow-up edit instruction' }));
  }

  return Result.succeed(trimmed);
};
