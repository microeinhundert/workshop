import { Array, ByteSize, HashSet, Iterable, Number, Option, pipe, Result, String } from 'effect';

import { MissingReferenceError, ValidationError } from '@/shared/model/domain-errors';
import type { OptionalReference } from '@/shared/model/schemas';

/**
 * Most optional references a draft may carry next to the scene and person.
 */
export const MAX_ADDITIONAL_REFERENCES = 8;

/**
 * Combined size limit of all reference images sent with one generation.
 */
const MAX_REFERENCE_SIZE = ByteSize.mebibytes(20);

/**
 * Longest description of what to use from a reference.
 */
const MAX_PURPOSE_LENGTH = 500;

/**
 * Roles reserved for the primary images, which optional references cannot use as keys.
 */
const PRIMARY_ROLES = HashSet.make('scene', 'person');

/**
 * Matches every `ref_image_N` citation in a prompt and captures its image index.
 */
const PROMPT_REFERENCE_PATTERN = /ref_image_(\d+)/gu;

/**
 * Reference keys are short lowercase identifiers such as `outfit` or `shoes`.
 */
const REFERENCE_KEY_PATTERN = /^[a-z][a-z0-9_-]{0,39}$/u;

/**
 * Whether an optional reference with the given key is attached.
 */
const hasReferenceKey = (references: readonly OptionalReference[], key: string) => {
  return Array.some(references, (reference) => {
    return reference.key === key;
  });
};

/**
 * Validates an optional reference key, rejecting primary roles and image tags that would
 * make the reference map ambiguous.
 */
export const requireReferenceKey = (key: string): Result.Result<string, ValidationError> => {
  const isValidKey = REFERENCE_KEY_PATTERN.test(key) && !HashSet.has(PRIMARY_ROLES, key) && !String.startsWith('ref_image_')(key);

  if (!isValidKey) {
    return Result.fail(ValidationError.make({ message: 'Use a short lowercase reference key, such as outfit or shoes' }));
  }

  return Result.succeed(key);
};

/**
 * Validates what to use from a reference and returns it trimmed.
 */
export const requireReferencePurpose = (purpose: string): Result.Result<string, ValidationError> => {
  const trimmed = String.trim(purpose);

  if (String.isEmpty(trimmed) || String.length(purpose) > MAX_PURPOSE_LENGTH) {
    return Result.fail(ValidationError.make({ message: 'Describe what to use from this reference in 1–500 characters' }));
  }

  return Result.succeed(trimmed);
};

/**
 * Fails when a new reference key would exceed the reference limit; replacing an existing
 * key is always allowed.
 */
export const requireReferenceCapacity = (references: readonly OptionalReference[], key: string): Result.Result<void, MissingReferenceError | ValidationError> => {
  if (Array.length(references) >= MAX_ADDITIONAL_REFERENCES && !hasReferenceKey(references, key)) {
    return Result.fail(ValidationError.make({ message: 'Use at most eight additional references (ten images including scene and person)' }));
  }

  return Result.void;
};

/**
 * Fails with MissingReferenceError when no reference with the given key is attached.
 */
export const requireReferenceExists = (references: readonly OptionalReference[], key: string): Result.Result<void, MissingReferenceError | ValidationError> => {
  if (!hasReferenceKey(references, key)) {
    return Result.fail(MissingReferenceError.make({ message: 'That optional reference is not attached to this draft' }));
  }

  return Result.void;
};

/**
 * Fails when the combined size of the reference images exceeds the budget.
 */
export const requireReferenceBudget = (bytes: number): Result.Result<void, ValidationError> => {
  if (ByteSize.isGreaterThan(ByteSize.bytes(bytes), MAX_REFERENCE_SIZE)) {
    return Result.fail(ValidationError.make({ message: 'Combined reference images must be at most 20 MiB; use smaller images or remove an optional reference' }));
  }

  return Result.void;
};

/**
 * Fails with MissingReferenceError when a reference's stored image has vanished, so the
 * user attaches it again instead of generating with a gap.
 */
export const requireStoredReference = <Asset>(asset: Asset | null | undefined): Result.Result<NonNullable<Asset>, MissingReferenceError> => {
  return Result.fromNullishOr(asset, () => {
    return MissingReferenceError.make({ message: 'A saved reference image is unavailable; attach it again before generating' });
  });
};

/**
 * Whether text cites a `ref_image_N` tag whose index is not below the number of attached
 * images.
 */
const citesMissingImage = (text: string, count: number) => {
  return pipe(
    text,
    String.matchAll(PROMPT_REFERENCE_PATTERN),
    Iterable.some((match) => {
      return pipe(Array.get(match, 1), Option.flatMap(Number.parse), Option.exists(Number.isGreaterThanOrEqualTo(count)));
    }),
  );
};

/**
 * Fails when text cites a `ref_image_N` tag beyond the number of attached images.
 */
export const requirePromptReferences = (text: string, count: number): Result.Result<void, ValidationError> => {
  if (citesMissingImage(text, count)) {
    return Result.fail(ValidationError.make({ message: 'The prompt or layout cites an image that is not attached; read the draft reference_map' }));
  }

  return Result.void;
};
