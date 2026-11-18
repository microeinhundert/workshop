import { Effect, HashSet, Predicate, type Result } from 'effect';

import { OperationError, type StudioFailure } from '@/shared/model/errors';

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

/** Recognizes the first-party failures Studio already classifies. */
export const isStudioFailure = (cause: unknown): cause is StudioFailure => {
  return cause instanceof Error && Predicate.hasProperty(cause, '_tag') && HashSet.has(STUDIO_FAILURE_TAGS, String(cause._tag));
};

/** Keeps a Studio failure as-is and wraps anything else in an OperationError. */
export const failure = (cause: unknown): StudioFailure => {
  if (!isStudioFailure(cause)) {
    return new OperationError('Studio could not complete this operation', { cause });
  }
  return cause;
};

/** Evaluate a pure Result lazily in the typed effect failure channel. */
export const domain = <Success, Failure>(operation: () => Result.Result<Success, Failure>): Effect.Effect<Success, Failure> => {
  return Effect.suspend(() => {
    return Effect.fromResult(operation());
  });
};

/** Runs a foreign asynchronous operation, classifying its rejection as a Studio failure. */
export const io = <Success>(operation: (signal: AbortSignal) => PromiseLike<Success>): Effect.Effect<Success, StudioFailure> => {
  return Effect.tryPromise({ catch: failure, try: operation });
};
