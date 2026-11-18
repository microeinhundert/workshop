import { Array, Predicate, Result, Schema, String } from 'effect';

import { MissingReferenceError, ValidationError } from '@/shared/model/domain-errors';
import type { Choices, ImageReference, ImageRole, Outfit, ParentRef, ReferenceSet } from '@/shared/model/types';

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
const isImageRole = Schema.is(Schema.Literals(['scene', 'person', 'reference']));

/**
 * Serializes styling choices to JSON text, failing when they cannot be represented as JSON.
 */
const encodeChoices = Schema.encodeResult(Schema.fromJsonString(Schema.Unknown));

/**
 * Validates a requested image role.
 */
export const requireImageRole = (role: string): Result.Result<ImageRole, ValidationError> => {
  if (!isImageRole(role)) {
    return Result.fail(new ValidationError({ message: 'Invalid image role' }));
  }

  return Result.succeed(role);
};

/**
 * Fails with MissingReferenceError until both the scene and the person image are attached.
 */
export const requireReferencePair = ({ person, scene }: ReferenceSet): Result.Result<{ person: ImageReference; scene: ImageReference }, MissingReferenceError> => {
  if (Predicate.isNullish(scene) || Predicate.isNullish(person)) {
    return Result.fail(new MissingReferenceError({ message: 'Add scene and person images first' }));
  }

  return Result.succeed({ person, scene });
};

/**
 * Fails while a draft still needs its prompt revised after its references changed.
 */
export const requireRevisedPrompt = (pending: boolean | undefined): Result.Result<void, ValidationError> => {
  if (pending === true) {
    return Result.fail(new ValidationError({ message: 'Save the complete revised composition prompt before generating this fresh version' }));
  }

  return Result.void;
};

/**
 * Validates that styling choices serialize to JSON within the size limit.
 */
export const requireChoices = (choices: Choices) => {
  return Result.gen(function* () {
    const serialized = yield* Result.mapError(encodeChoices(choices), () => {
      return new ValidationError({ message: 'Invalid choices' });
    });

    if (String.length(serialized) > MAX_CHOICES_LENGTH) {
      return yield* Result.fail(new ValidationError({ message: 'Choices too long' }));
    }

    return choices;
  });
};

/**
 * Validates that outfits are a list within the outfit limit.
 */
export const requireOutfits = (outfits: Outfit[]): Result.Result<Outfit[], ValidationError> => {
  if (!Array.isArray(outfits) || Array.length(outfits) > MAX_OUTFITS) {
    return Result.fail(new ValidationError({ message: 'Invalid outfits' }));
  }

  return Result.succeed(outfits);
};

/**
 * Validates a follow-up edit instruction and returns it trimmed.
 */
export const requireEditInstruction = (instruction: string): Result.Result<string, ValidationError> => {
  const trimmed = String.trim(instruction);

  if (String.isEmpty(trimmed) || String.length(instruction) > MAX_EDIT_INSTRUCTION_LENGTH) {
    return Result.fail(new ValidationError({ message: 'Provide the follow-up edit instruction' }));
  }

  return Result.succeed(trimmed);
};

/**
 * Rejects older branched drafts that were built on a generated image instead of the
 * original references, since they can no longer generate.
 */
export const requireOriginalRevisionReferences = (parent: null | ParentRef | undefined, mode: null | string | undefined): Result.Result<void, ValidationError> => {
  if (Predicate.isNotNullish(parent) && mode !== 'original') {
    return Result.fail(new ValidationError({ message: 'This older draft uses a generated base. Create a fresh prompt revision with compose_edit from its completed source version.' }));
  }

  return Result.void;
};
