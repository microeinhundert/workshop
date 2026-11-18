import { HashSet, Result } from 'effect';

import { MissingReferenceError, ValidationError } from '@/shared/model/domain-errors';
import type { OptionalReference } from '@/shared/model/types';

/**
 * Most optional references a draft may carry next to the scene and person.
 */
export const MAX_ADDITIONAL_REFERENCES = 8;

/**
 * Combined size limit of all reference images sent with one generation.
 */
export const MAX_REFERENCE_BYTES = 20 * 1024 * 1024;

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
  return references.some((reference) => {
    return reference.key === key;
  });
};

/**
 * Validates an optional reference key, rejecting primary roles and image tags that would
 * make the reference map ambiguous.
 */
export const requireReferenceKey = (key: unknown): Result.Result<string, ValidationError> => {
  const isValidKey = typeof key === 'string' && REFERENCE_KEY_PATTERN.test(key) && !HashSet.has(PRIMARY_ROLES, key) && !key.startsWith('ref_image_');

  if (!isValidKey) {
    return Result.fail(new ValidationError('Use a short lowercase reference key, such as outfit or shoes'));
  }

  return Result.succeed(key);
};

/**
 * Validates what to use from a reference and returns it trimmed.
 */
export const requireReferencePurpose = (purpose: unknown): Result.Result<string, ValidationError> => {
  const isValidPurpose = typeof purpose === 'string' && purpose.trim() !== '' && purpose.length <= MAX_PURPOSE_LENGTH;

  if (!isValidPurpose) {
    return Result.fail(new ValidationError('Describe what to use from this reference in 1–500 characters'));
  }

  return Result.succeed(purpose.trim());
};

/**
 * Fails when a new reference key would exceed the reference limit; replacing an existing
 * key is always allowed.
 */
export const requireReferenceCapacity = (references: readonly OptionalReference[], key: string): Result.Result<void, MissingReferenceError | ValidationError> => {
  if (references.length >= MAX_ADDITIONAL_REFERENCES && !hasReferenceKey(references, key)) {
    return Result.fail(new ValidationError('Use at most eight additional references (ten images including scene and person)'));
  }

  return Result.void;
};

/**
 * Fails with MissingReferenceError when no reference with the given key is attached.
 */
export const requireReferenceExists = (references: readonly OptionalReference[], key: string): Result.Result<void, MissingReferenceError | ValidationError> => {
  if (!hasReferenceKey(references, key)) {
    return Result.fail(new MissingReferenceError('That optional reference is not attached to this draft'));
  }

  return Result.void;
};

/**
 * Fails when the combined size of the reference images exceeds the budget.
 */
export const requireReferenceBudget = (bytes: number): Result.Result<void, ValidationError> => {
  if (bytes > MAX_REFERENCE_BYTES) {
    return Result.fail(new ValidationError('Combined reference images must be at most 20 MiB; use smaller images or remove an optional reference'));
  }

  return Result.void;
};

/**
 * Fails with MissingReferenceError when a reference's stored image has vanished, so the
 * user attaches it again instead of generating with a gap.
 */
export const requireStoredReference = <Asset>(asset: Asset | null | undefined): Result.Result<Asset, MissingReferenceError> => {
  if (asset === null || asset === undefined) {
    return Result.fail(new MissingReferenceError('A saved reference image is unavailable; attach it again before generating'));
  }

  return Result.succeed(asset);
};

/**
 * Whether text cites a `ref_image_N` tag whose index is not below the number of attached
 * images.
 */
const citesMissingImage = (text: string, count: number) => {
  return [...text.matchAll(PROMPT_REFERENCE_PATTERN)].some((match) => {
    return Number(match[1]) >= count;
  });
};

/**
 * Fails when text cites a `ref_image_N` tag beyond the number of attached images.
 */
export const requirePromptReferences = (text: string, count: number): Result.Result<void, ValidationError> => {
  if (citesMissingImage(text, count)) {
    return Result.fail(new ValidationError('The prompt or layout cites an image that is not attached; read the draft reference_map'));
  }

  return Result.void;
};
