import { HashSet, Result } from 'effect';
import type { Composition } from '../domain/composition.ts';
import type { GenerationRecord } from './ports.ts';
import type { GenerationRef } from '../domain/identity.ts';
import { MAX_POLL_WAIT_SECONDS } from './polling-policy.ts';
import { ValidationError } from '../domain/errors.ts';
import {
  NotFoundError,
  ConnectionRequiredError,
  ResultUnavailableError,
} from './errors.ts';

export const requireComposition = (
  value: Composition | null,
): Result.Result<Composition, NotFoundError> =>
  value
    ? Result.succeed(value)
    : Result.fail(new NotFoundError('Composition not found'));
export const requireGeneration = (
  value: GenerationRecord | null,
  message = 'Job not found',
): Result.Result<GenerationRecord, NotFoundError> =>
  value ? Result.succeed(value) : Result.fail(new NotFoundError(message));
export const requireStoredResult = <A>(
  value: A | null,
  message = 'Result not stored yet; poll the existing job',
): Result.Result<A, ResultUnavailableError> =>
  value ? Result.succeed(value) : Result.fail(new ResultUnavailableError(message));
export const requireBflConnection = (
  key: string | null,
  message: string,
): Result.Result<string, ConnectionRequiredError> =>
  key ? Result.succeed(key) : Result.fail(new ConnectionRequiredError(message));
export const requireDownloadOffset = (
  offset: number,
): Result.Result<void, ValidationError> =>
  Number.isSafeInteger(offset) && offset >= 0
    ? Result.succeed(undefined)
    : Result.fail(new ValidationError('Invalid download offset'));
export const requireBflKey = (key: string): Result.Result<string, ValidationError> =>
  typeof key === 'string' && key.trim().length >= 8 && key.length <= 4096
    ? Result.succeed(key.trim())
    : Result.fail(new ValidationError('Enter a valid BFL key'));
export const requireVisibleGeneration = (
  value: GenerationRecord | null,
): Result.Result<GenerationRecord, NotFoundError> =>
  value && !value.deleted
    ? Result.succeed(value)
    : Result.fail(new NotFoundError('Generation deleted'));
export const requireGalleryCursor = (
  cursor: string | undefined,
): Result.Result<void, ValidationError> =>
  cursor === undefined || (typeof cursor === 'string' && cursor.length <= 4096)
    ? Result.succeed(undefined)
    : Result.fail(new ValidationError('Invalid generations cursor'));
export const requirePollWait = (
  seconds: number,
): Result.Result<void, ValidationError> =>
  Number.isInteger(seconds) && seconds >= 0 && seconds <= MAX_POLL_WAIT_SECONDS
    ? Result.succeed(undefined)
    : Result.fail(
        new ValidationError(
          `Polling wait must be an integer from 0 to ${MAX_POLL_WAIT_SECONDS} seconds`,
        ),
      );
export function requireUnvisitedRevision(
  ref: GenerationRef,
  visited: HashSet.HashSet<string>,
): Result.Result<HashSet.HashSet<string>, ValidationError> {
  const key = JSON.stringify(ref.toJSON());
  if (HashSet.has(visited, key) || HashSet.size(visited) >= 100)
    return Result.fail(
      new ValidationError('Original reference history is invalid or too deep'),
    );
  return Result.succeed(HashSet.add(visited, key));
}
