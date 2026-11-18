import { Result, Schema } from 'effect';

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
 * Validates an image role coming from untrusted input.
 */
export const requireImageRole = (role: unknown): Result.Result<ImageRole, ValidationError> => {
  if (!isImageRole(role)) {
    return Result.fail(new ValidationError('Invalid image role'));
  }

  return Result.succeed(role);
};

/**
 * Fails with MissingReferenceError until both the scene and the person image are attached.
 */
export const requireReferencePair = ({ person, scene }: ReferenceSet): Result.Result<{ person: ImageReference; scene: ImageReference }, MissingReferenceError> => {
  if (!scene || !person) {
    return Result.fail(new MissingReferenceError('Add scene and person images first'));
  }

  return Result.succeed({ person, scene });
};

/**
 * Fails while a draft still needs its prompt revised after its references changed.
 */
export const requireRevisedPrompt = (pending: boolean | undefined): Result.Result<void, ValidationError> => {
  if (pending === true) {
    return Result.fail(new ValidationError('Save the complete revised composition prompt before generating this fresh version'));
  }

  return Result.void;
};

/**
 * Validates that styling choices serialize to JSON within the size limit.
 */
export const requireChoices = (choices: Choices) => {
  return Result.gen(function* () {
    const serialized = yield* Result.try({
      catch: () => {
        return new ValidationError('Invalid choices');
      },
      try: () => {
        return JSON.stringify(choices);
      },
    });

    if (serialized.length > MAX_CHOICES_LENGTH) {
      return yield* Result.fail(new ValidationError('Choices too long'));
    }

    return choices;
  });
};

/**
 * Validates that outfits are a list within the outfit limit.
 */
export const requireOutfits = (outfits: Outfit[]): Result.Result<Outfit[], ValidationError> => {
  if (!Array.isArray(outfits) || outfits.length > MAX_OUTFITS) {
    return Result.fail(new ValidationError('Invalid outfits'));
  }

  return Result.succeed(outfits);
};

/**
 * Validates a follow-up edit instruction and returns it trimmed.
 */
export const requireEditInstruction = (instruction: string): Result.Result<string, ValidationError> => {
  const isValidInstruction = typeof instruction === 'string' && instruction.trim() !== '' && instruction.length <= MAX_EDIT_INSTRUCTION_LENGTH;

  if (!isValidInstruction) {
    return Result.fail(new ValidationError('Provide the follow-up edit instruction'));
  }

  return Result.succeed(instruction.trim());
};

/**
 * Rejects older branched drafts that were built on a generated image instead of the
 * original references, since they can no longer generate.
 */
export const requireOriginalRevisionReferences = (parent: null | ParentRef | undefined, mode: null | string | undefined): Result.Result<void, ValidationError> => {
  if (parent && mode !== 'original') {
    return Result.fail(new ValidationError('This older draft uses a generated base. Create a fresh prompt revision with compose_edit from its completed source version.'));
  }

  return Result.void;
};
