import { HashSet, Option, Predicate, Result, Schema, String } from 'effect';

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
export const requireGeneration = (value: GenerationRecord | null, message = 'Job not found'): Result.Result<GenerationRecord, NotFoundError> => {
  return Result.fromOption(Option.fromNullOr(value), () => {
    return new NotFoundError({ message });
  });
};

/**
 * Fails with a result-unavailable error until the generation's image has been stored.
 */
export const requireStoredResult = <Value>(value: null | Value, message = 'Result not stored yet; poll the existing job'): Result.Result<Value, ResultUnavailableError> => {
  return Result.fromOption(Option.fromNullOr(value), () => {
    return new ResultUnavailableError({ message });
  });
};

/**
 * Fails unless a download range offset is a non-negative safe integer.
 */
export const requireDownloadOffset = (offset: number): Result.Result<void, ValidationError> => {
  if (!isDownloadOffset(offset)) {
    return Result.fail(new ValidationError({ message: 'Invalid download offset' }));
  }

  return Result.void;
};

/**
 * Fails with a not-found error when the record is missing or deleted, so tombstones never leak to callers.
 */
export const requireVisibleGeneration = (value: GenerationRecord | null): Result.Result<GenerationRecord, NotFoundError> => {
  if (Predicate.isNull(value) || value.isDeleted) {
    return Result.fail(new NotFoundError({ message: 'Generation deleted' }));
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
    return Result.fail(new ValidationError({ message: 'Invalid generations cursor' }));
  }

  return Result.void;
};

/**
 * Fails unless the requested polling wait is a whole number of seconds within the allowed window.
 */
export const requirePollWait = (seconds: number): Result.Result<void, ValidationError> => {
  if (!isPollWait(seconds)) {
    return Result.fail(new ValidationError({ message: `Polling wait must be an integer from 0 to ${MAX_POLL_WAIT_SECONDS} seconds` }));
  }

  return Result.void;
};

/**
 * Adds a revision to the set visited while walking a follow-up chain, failing on a cycle or when the chain
 * grows too deep.
 */
export const requireUnvisitedRevision = (ref: GenerationRef, visited: HashSet.HashSet<string>): Result.Result<HashSet.HashSet<string>, ValidationError> => {
  // Identifiers never contain a slash, so the joined key is unambiguous.
  const key = `${ref.draftId}/${ref.requestId}`;

  if (HashSet.has(visited, key) || HashSet.size(visited) >= MAX_REVISION_DEPTH) {
    return Result.fail(new ValidationError({ message: 'Original reference history is invalid or too deep' }));
  }

  return Result.succeed(HashSet.add(visited, key));
};
