import { Result } from 'effect';
import type { OptionalReference } from './types.ts';
import { ValidationError, MissingReferenceError } from './errors.ts';
export const MAX_ADDITIONAL_REFERENCES = 8;
export const MAX_REFERENCE_BYTES = 20 * 1024 * 1024;
export const requireReferenceKey = (
  key: unknown,
): Result.Result<string, ValidationError> =>
  typeof key === 'string' &&
  /^[a-z][a-z0-9_-]{0,39}$/.test(key) &&
  !['scene', 'person'].includes(key) &&
  !key.startsWith('ref_image_')
    ? Result.succeed(key)
    : Result.fail(
        new ValidationError(
          'Use a short lowercase reference key, such as outfit or shoes',
        ),
      );
export const requireReferencePurpose = (
  purpose: unknown,
): Result.Result<string, ValidationError> =>
  typeof purpose === 'string' && !!purpose.trim() && purpose.length <= 500
    ? Result.succeed(purpose.trim())
    : Result.fail(
        new ValidationError(
          'Describe what to use from this reference in 1–500 characters',
        ),
      );
export const requireReferenceCapacity = (
  references: readonly OptionalReference[],
  key: string,
): Result.Result<void, ValidationError | MissingReferenceError> =>
  references.length < MAX_ADDITIONAL_REFERENCES ||
  references.some((item) => item.key === key)
    ? Result.succeed(undefined)
    : Result.fail(
        new ValidationError(
          'Use at most eight additional references (ten images including scene and person)',
        ),
      );
export const requireReferenceExists = (
  references: readonly OptionalReference[],
  key: string,
): Result.Result<void, ValidationError | MissingReferenceError> =>
  references.some((item) => item.key === key)
    ? Result.succeed(undefined)
    : Result.fail(
        new MissingReferenceError(
          'That optional reference is not attached to this draft',
        ),
      );
export const requireReferenceBudget = (
  bytes: number,
): Result.Result<void, ValidationError> =>
  bytes <= MAX_REFERENCE_BYTES
    ? Result.succeed(undefined)
    : Result.fail(
        new ValidationError(
          'Combined reference images must be at most 20 MiB; use smaller images or remove an optional reference',
        ),
      );
export const requireStoredReference = <A>(
  asset: A | null | undefined,
): Result.Result<A, MissingReferenceError> =>
  asset
    ? Result.succeed(asset)
    : Result.fail(
        new MissingReferenceError(
          'A saved reference image is unavailable; attach it again before generating',
        ),
      );
export function requirePromptReferences(
  text: string,
  count: number,
): Result.Result<void, ValidationError> {
  return Array.from(text.matchAll(/ref_image_(\d+)/g)).some(
    (match) => Number(match[1]) >= count,
  )
    ? Result.fail(
        new ValidationError(
          'The prompt or layout cites an image that is not attached; read the draft reference_map',
        ),
      )
    : Result.succeed(undefined);
}
