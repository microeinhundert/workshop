import { Effect, Result } from 'effect';
import { OperationError, type StudioFailure } from './errors.ts';

const failureTags = new Set([
  'ValidationError',
  'MissingReferenceError',
  'GenerationNotReadyError',
  'NotFoundError',
  'ConnectionRequiredError',
  'ResultUnavailableError',
  'PreviewUnavailableError',
  'StorageConflictError',
  'BflError',
  'CredentialConfigurationError',
  'AttachmentError',
  'OperationError',
]);
export function isStudioFailure(cause: unknown): cause is StudioFailure {
  return (
    cause instanceof Error && '_tag' in cause && failureTags.has(String(cause._tag))
  );
}
export const failure = (cause: unknown): StudioFailure =>
  isStudioFailure(cause)
    ? cause
    : new OperationError('Studio could not complete this operation', { cause });
/** Evaluate a pure Result lazily in the typed effect failure channel. */
export const domain = <A, E>(
  operation: () => Result.Result<A, E>,
): Effect.Effect<A, E> => Effect.suspend(() => Effect.fromResult(operation()));
export const io = <A>(
  operation: (signal: AbortSignal) => PromiseLike<A>,
): Effect.Effect<A, StudioFailure> =>
  Effect.tryPromise({ try: operation, catch: failure });
