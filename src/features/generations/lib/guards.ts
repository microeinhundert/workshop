import { HashSet, Result } from 'effect';

import { MAX_POLL_WAIT_SECONDS } from '@/features/generations/model/polling-policy';
import type { GenerationRecord } from '@/features/generations/model/ports';
import { ValidationError } from '@/shared/model/domain-errors';
import { NotFoundError, ResultUnavailableError } from '@/shared/model/errors';
import type { GenerationRef } from '@/shared/model/identity';

/**
 * Longest gallery cursor accepted, rejecting oversized values before they reach storage listing.
 */
const MAX_GALLERY_CURSOR_LENGTH = 4096;

/**
 * Most follow-up revisions walked back when restoring original references, bounding the walk on corrupt
 * or very long histories.
 */
const MAX_REVISION_DEPTH = 100;

/**
 * Fails with a not-found error when no generation record exists for the request.
 */
export const requireGeneration = (value: GenerationRecord | null, message = 'Job not found'): Result.Result<GenerationRecord, NotFoundError> => {
  if (value === null) {
    return Result.fail(new NotFoundError(message));
  }

  return Result.succeed(value);
};

/**
 * Fails with a result-unavailable error until the generation's image has been stored.
 */
export const requireStoredResult = <Value>(value: null | Value, message = 'Result not stored yet; poll the existing job'): Result.Result<Value, ResultUnavailableError> => {
  if (value === null) {
    return Result.fail(new ResultUnavailableError(message));
  }

  return Result.succeed(value);
};

/**
 * Fails unless a download range offset is a non-negative safe integer.
 */
export const requireDownloadOffset = (offset: number): Result.Result<void, ValidationError> => {
  if (!Number.isSafeInteger(offset) || offset < 0) {
    return Result.fail(new ValidationError('Invalid download offset'));
  }

  return Result.void;
};

/**
 * Fails with a not-found error when the record is missing or deleted, so tombstones never leak to callers.
 */
export const requireVisibleGeneration = (value: GenerationRecord | null): Result.Result<GenerationRecord, NotFoundError> => {
  if (value === null || value.isDeleted) {
    return Result.fail(new NotFoundError('Generation deleted'));
  }

  return Result.succeed(value);
};

/**
 * Fails when a gallery cursor is present but not a reasonably sized string.
 */
export const requireGalleryCursor = (cursor: string | undefined): Result.Result<void, ValidationError> => {
  if (cursor === undefined) {
    return Result.void;
  }

  if (typeof cursor !== 'string' || cursor.length > MAX_GALLERY_CURSOR_LENGTH) {
    return Result.fail(new ValidationError('Invalid generations cursor'));
  }

  return Result.void;
};

/**
 * Fails unless the requested polling wait is a whole number of seconds within the allowed window.
 */
export const requirePollWait = (seconds: number): Result.Result<void, ValidationError> => {
  if (!Number.isInteger(seconds) || seconds < 0 || seconds > MAX_POLL_WAIT_SECONDS) {
    return Result.fail(new ValidationError(`Polling wait must be an integer from 0 to ${MAX_POLL_WAIT_SECONDS} seconds`));
  }

  return Result.void;
};

/**
 * Adds a revision to the set visited while walking a follow-up chain, failing on a cycle or when the chain
 * grows too deep.
 */
export const requireUnvisitedRevision = (ref: GenerationRef, visited: HashSet.HashSet<string>): Result.Result<HashSet.HashSet<string>, ValidationError> => {
  const key = JSON.stringify(ref.toJSON());

  if (HashSet.has(visited, key) || HashSet.size(visited) >= MAX_REVISION_DEPTH) {
    return Result.fail(new ValidationError('Original reference history is invalid or too deep'));
  }

  return Result.succeed(HashSet.add(visited, key));
};
