import { Duration, Option, Result, Schema, String } from 'effect';

import { type GenerationRecord, requireSingleGeneration } from '@/features/generations/model/generation-record';
import { MAX_POLL_WAIT_SECONDS } from '@/features/generations/model/polling-policy';
import { ValidationError } from '@/shared/model/domain-errors';
import { NotFoundError, ResultUnavailableError } from '@/shared/model/errors';

/**
 * Longest gallery cursor accepted, rejecting oversized values before they reach storage listing.
 */
const MAX_GALLERY_CURSOR_LENGTH = 4096;

/**
 * Whether a download range offset is a non-negative safe integer.
 */
const isDownloadOffset = Schema.is(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)));

/**
 * Whether a polling wait is a whole number of seconds within the allowed window.
 */
const isPollWait = Schema.is(Schema.Int.check(Schema.isBetween({ maximum: MAX_POLL_WAIT_SECONDS, minimum: 0 })));

/**
 * Fails with a not-found error when no generation record exists for the request.
 */
export const requireGeneration = (value: Option.Option<GenerationRecord>, message = 'Job not found'): Result.Result<GenerationRecord, NotFoundError> => {
  return Result.fromOption(value, () => {
    return NotFoundError.make({ message });
  });
};

/**
 * Fails unless a stored record exists and is an individual generation.
 */
export const requireStoredGeneration = (found: Option.Option<GenerationRecord>) => {
  return Result.flatMap(requireGeneration(found), requireSingleGeneration);
};

/**
 * Fails with a result-unavailable error until the generation's image has been stored.
 */
export const requireStoredResult = <Value>(value: Option.Option<Value>, message = 'Result not stored yet; poll the existing job'): Result.Result<Value, ResultUnavailableError> => {
  return Result.fromOption(value, () => {
    return ResultUnavailableError.make({ message });
  });
};

/**
 * Fails unless a download range offset is a non-negative safe integer.
 */
export const requireDownloadOffset = (offset: number): Result.Result<void, ValidationError> => {
  if (!isDownloadOffset(offset)) {
    return Result.fail(ValidationError.make({ message: 'Invalid download offset' }));
  }

  return Result.void;
};

/**
 * Fails with a not-found error when the record is deleted, so tombstones never leak to callers.
 */
export const requireVisibleGeneration = (value: GenerationRecord): Result.Result<GenerationRecord, NotFoundError> => {
  if (value.isDeleted) {
    return Result.fail(NotFoundError.make({ message: 'Generation deleted' }));
  }

  return Result.succeed(value);
};

/**
 * Fails when a gallery cursor is present but longer than any cursor storage issues.
 */
export const requireGalleryCursor = (cursor: string | undefined): Result.Result<void, ValidationError> => {
  const isOversized = Option.exists(Option.fromUndefinedOr(cursor), (value) => {
    return String.length(value) > MAX_GALLERY_CURSOR_LENGTH;
  });

  if (isOversized) {
    return Result.fail(ValidationError.make({ message: 'Invalid generations cursor' }));
  }

  return Result.void;
};

/**
 * The requested polling wait as a duration, failing unless it is a whole number of seconds within the allowed window.
 */
export const requirePollWait = (seconds: number): Result.Result<Duration.Duration, ValidationError> => {
  if (!isPollWait(seconds)) {
    return Result.fail(ValidationError.make({ message: `Polling wait must be an integer from 0 to ${MAX_POLL_WAIT_SECONDS} seconds` }));
  }

  return Result.succeed(Duration.seconds(seconds));
};
