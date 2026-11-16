import { MAX_POLL_WAIT_SECONDS } from './polling-policy.js';
import { ValidationError } from '../domain/errors.js';
import {
  NotFoundError,
  ConnectionRequiredError,
  ResultUnavailableError,
} from './errors.js';

export function requireComposition(composition) {
  if (!composition) throw new NotFoundError('Composition not found');
  return composition;
}
export function requireGeneration(generation, message = 'Job not found') {
  if (!generation) throw new NotFoundError(message);
  return generation;
}
export function requireStoredResult(
  result,
  message = 'Result not stored yet; poll the existing job',
) {
  if (!result) throw new ResultUnavailableError(message);
  return result;
}
export function requireBflConnection(key, message) {
  if (!key) throw new ConnectionRequiredError(message);
  return key;
}
export function requireDownloadOffset(offset) {
  if (!Number.isSafeInteger(offset) || offset < 0)
    throw new ValidationError('Invalid download offset');
}
export function requireBflKey(key) {
  if (typeof key !== 'string' || key.trim().length < 8 || key.length > 4096)
    throw new ValidationError('Enter a valid BFL key');
  return key.trim();
}

export function requireVisibleGeneration(generation) {
  if (generation.deleted) throw new NotFoundError('Generation deleted');
}
export function requireGalleryCursor(cursor) {
  if (cursor !== undefined && (typeof cursor !== 'string' || cursor.length > 4096))
    throw new ValidationError('Invalid generations cursor');
}

export function requirePollWait(seconds) {
  if (!Number.isInteger(seconds) || seconds < 0 || seconds > MAX_POLL_WAIT_SECONDS)
    throw new ValidationError(
      `Polling wait must be an integer from 0 to ${MAX_POLL_WAIT_SECONDS} seconds`,
    );
}

export function requireUnvisitedRevision(ref, visited) {
  const key = JSON.stringify(ref.toJSON());
  if (visited.has(key) || visited.size >= 100)
    throw new ValidationError('Original reference history is invalid or too deep');
  visited.add(key);
}
