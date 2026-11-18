import { HashSet, Result } from 'effect';

import { MissingReferenceError, ValidationError } from '@/shared/model/domain-errors';
import type { OptionalReference } from '@/shared/model/types';

export const MAX_ADDITIONAL_REFERENCES = 8;

export const MAX_REFERENCE_BYTES = 20 * 1024 * 1024;

const MAX_PURPOSE_LENGTH = 500;

const PRIMARY_ROLES = HashSet.make('scene', 'person');

const PROMPT_REFERENCE_PATTERN = /ref_image_(\d+)/gu;

const REFERENCE_KEY_PATTERN = /^[a-z][a-z0-9_-]{0,39}$/u;

const hasReferenceKey = (references: readonly OptionalReference[], key: string) => {
  return references.some((reference) => {
    return reference.key === key;
  });
};

export const requireReferenceKey = (key: unknown): Result.Result<string, ValidationError> => {
  const isValidKey = typeof key === 'string' && REFERENCE_KEY_PATTERN.test(key) && !HashSet.has(PRIMARY_ROLES, key) && !key.startsWith('ref_image_');
  if (!isValidKey) {
    return Result.fail(new ValidationError('Use a short lowercase reference key, such as outfit or shoes'));
  }
  return Result.succeed(key);
};

export const requireReferencePurpose = (purpose: unknown): Result.Result<string, ValidationError> => {
  const isValidPurpose = typeof purpose === 'string' && purpose.trim() !== '' && purpose.length <= MAX_PURPOSE_LENGTH;
  if (!isValidPurpose) {
    return Result.fail(new ValidationError('Describe what to use from this reference in 1–500 characters'));
  }
  return Result.succeed(purpose.trim());
};

export const requireReferenceCapacity = (references: readonly OptionalReference[], key: string): Result.Result<void, MissingReferenceError | ValidationError> => {
  if (references.length >= MAX_ADDITIONAL_REFERENCES && !hasReferenceKey(references, key)) {
    return Result.fail(new ValidationError('Use at most eight additional references (ten images including scene and person)'));
  }
  return Result.void;
};

export const requireReferenceExists = (references: readonly OptionalReference[], key: string): Result.Result<void, MissingReferenceError | ValidationError> => {
  if (!hasReferenceKey(references, key)) {
    return Result.fail(new MissingReferenceError('That optional reference is not attached to this draft'));
  }
  return Result.void;
};

export const requireReferenceBudget = (bytes: number): Result.Result<void, ValidationError> => {
  if (bytes > MAX_REFERENCE_BYTES) {
    return Result.fail(new ValidationError('Combined reference images must be at most 20 MiB; use smaller images or remove an optional reference'));
  }
  return Result.void;
};

export const requireStoredReference = <Asset>(asset: Asset | null | undefined): Result.Result<Asset, MissingReferenceError> => {
  if (asset === null || asset === undefined) {
    return Result.fail(new MissingReferenceError('A saved reference image is unavailable; attach it again before generating'));
  }
  return Result.succeed(asset);
};

export const requirePromptReferences = (text: string, count: number): Result.Result<void, ValidationError> => {
  const citesMissingImage = [...text.matchAll(PROMPT_REFERENCE_PATTERN)].some((match) => {
    return Number(match[1]) >= count;
  });
  if (citesMissingImage) {
    return Result.fail(new ValidationError('The prompt or layout cites an image that is not attached; read the draft reference_map'));
  }
  return Result.void;
};
