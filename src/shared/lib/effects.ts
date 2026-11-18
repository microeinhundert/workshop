import { Effect, HashSet, Predicate, type Result } from 'effect';

import { OperationError, type StudioFailure } from '@/shared/model/errors';

/**
 * Tags of every error in {@link StudioFailure}.
 * Must list each member of the union, so errors crossing a foreign boundary keep their classification.
 */
const STUDIO_FAILURE_TAGS = HashSet.make(
  'AttachmentError',
  'BflError',
  'ConnectionRequiredError',
  'CredentialConfigurationError',
  'GenerationNotReadyError',
  'MissingReferenceError',
  'NotFoundError',
  'OperationError',
  'PreviewUnavailableError',
  'ResultUnavailableError',
  'StorageConflictError',
  'ValidationError',
);

/**
 * Recognizes the first-party failures Studio already classifies.
 */
export const isStudioFailure = (cause: unknown): cause is StudioFailure => {
  return Predicate.isError(cause) && Predicate.hasProperty(cause, '_tag') && Predicate.isString(cause._tag) && HashSet.has(STUDIO_FAILURE_TAGS, cause._tag);
};

/**
 * Keeps a Studio failure as-is and wraps anything else in an OperationError.
 */
export const failure = (cause: unknown): StudioFailure => {
  if (!isStudioFailure(cause)) {
    return new OperationError('Studio could not complete this operation', { cause });
  }

  return cause;
};

/**
 * Lifts pure, fallible domain logic into an Effect, evaluating it lazily on each run.
 * Its `Result` failure lands in the typed failure channel.
 */
export const domain = <Success, Failure>(operation: () => Result.Result<Success, Failure>): Effect.Effect<Success, Failure> => {
  return Effect.suspend(() => {
    return Effect.fromResult(operation());
  });
};

/**
 * Runs a foreign asynchronous operation, classifying its rejection as a Studio failure.
 * The operation receives an AbortSignal that fires when the fiber is interrupted.
 */
export const io = <Success>(operation: (signal: AbortSignal) => PromiseLike<Success>): Effect.Effect<Success, StudioFailure> => {
  return Effect.tryPromise({ catch: failure, try: operation });
};
