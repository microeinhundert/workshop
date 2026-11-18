import { HashSet, Result } from 'effect';

import { MAX_POLL_WAIT_SECONDS } from '@/features/generations/model/polling-policy';
import type { GenerationRecord } from '@/features/generations/model/ports';
import { ValidationError } from '@/shared/model/domain-errors';
import { NotFoundError, ResultUnavailableError } from '@/shared/model/errors';
import type { GenerationRef } from '@/shared/model/identity';

export const requireGeneration = (value: GenerationRecord | null, message = 'Job not found'): Result.Result<GenerationRecord, NotFoundError> => (value ? Result.succeed(value) : Result.fail(new NotFoundError(message)));
export const requireStoredResult = <A>(value: A | null, message = 'Result not stored yet; poll the existing job'): Result.Result<A, ResultUnavailableError> =>
  value ? Result.succeed(value) : Result.fail(new ResultUnavailableError(message));
export const requireDownloadOffset = (offset: number): Result.Result<void, ValidationError> =>
  Number.isSafeInteger(offset) && offset >= 0 ? Result.succeed(undefined) : Result.fail(new ValidationError('Invalid download offset'));
export const requireVisibleGeneration = (value: GenerationRecord | null): Result.Result<GenerationRecord, NotFoundError> =>
  value && !value.deleted ? Result.succeed(value) : Result.fail(new NotFoundError('Generation deleted'));
export const requireGalleryCursor = (cursor: string | undefined): Result.Result<void, ValidationError> =>
  cursor === undefined || (typeof cursor === 'string' && cursor.length <= 4096) ? Result.succeed(undefined) : Result.fail(new ValidationError('Invalid generations cursor'));
export const requirePollWait = (seconds: number): Result.Result<void, ValidationError> =>
  Number.isInteger(seconds) && seconds >= 0 && seconds <= MAX_POLL_WAIT_SECONDS
    ? Result.succeed(undefined)
    : Result.fail(new ValidationError(`Polling wait must be an integer from 0 to ${MAX_POLL_WAIT_SECONDS} seconds`));
export function requireUnvisitedRevision(ref: GenerationRef, visited: HashSet.HashSet<string>): Result.Result<HashSet.HashSet<string>, ValidationError> {
  const key = JSON.stringify(ref.toJSON());
  if (HashSet.has(visited, key) || HashSet.size(visited) >= 100) return Result.fail(new ValidationError('Original reference history is invalid or too deep'));
  return Result.succeed(HashSet.add(visited, key));
}
