import { HashSet, Result } from 'effect';

import { MAX_POLL_WAIT_SECONDS } from '@/features/generations/model/polling-policy';
import type { GenerationRecord } from '@/features/generations/model/ports';
import { ValidationError } from '@/shared/model/domain-errors';
import { NotFoundError, ResultUnavailableError } from '@/shared/model/errors';
import type { GenerationRef } from '@/shared/model/identity';

const MAX_GALLERY_CURSOR_LENGTH = 4096;

const MAX_REVISION_DEPTH = 100;

export const requireGeneration = (value: GenerationRecord | null, message = 'Job not found'): Result.Result<GenerationRecord, NotFoundError> => {
  if (value === null) {
    return Result.fail(new NotFoundError(message));
  }
  return Result.succeed(value);
};

export const requireStoredResult = <Value>(value: null | Value, message = 'Result not stored yet; poll the existing job'): Result.Result<Value, ResultUnavailableError> => {
  if (value === null) {
    return Result.fail(new ResultUnavailableError(message));
  }
  return Result.succeed(value);
};

export const requireDownloadOffset = (offset: number): Result.Result<void, ValidationError> => {
  if (!Number.isSafeInteger(offset) || offset < 0) {
    return Result.fail(new ValidationError('Invalid download offset'));
  }
  return Result.void;
};

export const requireVisibleGeneration = (value: GenerationRecord | null): Result.Result<GenerationRecord, NotFoundError> => {
  if (value === null || value.deleted) {
    return Result.fail(new NotFoundError('Generation deleted'));
  }
  return Result.succeed(value);
};

export const requireGalleryCursor = (cursor: string | undefined): Result.Result<void, ValidationError> => {
  if (cursor === undefined) {
    return Result.void;
  }
  if (typeof cursor !== 'string' || cursor.length > MAX_GALLERY_CURSOR_LENGTH) {
    return Result.fail(new ValidationError('Invalid generations cursor'));
  }
  return Result.void;
};

export const requirePollWait = (seconds: number): Result.Result<void, ValidationError> => {
  if (!Number.isInteger(seconds) || seconds < 0 || seconds > MAX_POLL_WAIT_SECONDS) {
    return Result.fail(new ValidationError(`Polling wait must be an integer from 0 to ${MAX_POLL_WAIT_SECONDS} seconds`));
  }
  return Result.void;
};

export const requireUnvisitedRevision = (ref: GenerationRef, visited: HashSet.HashSet<string>): Result.Result<HashSet.HashSet<string>, ValidationError> => {
  const key = JSON.stringify(ref.toJSON());
  if (HashSet.has(visited, key) || HashSet.size(visited) >= MAX_REVISION_DEPTH) {
    return Result.fail(new ValidationError('Original reference history is invalid or too deep'));
  }
  return Result.succeed(HashSet.add(visited, key));
};
