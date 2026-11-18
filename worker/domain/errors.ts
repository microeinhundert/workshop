import { taggedError } from '../shared/tagged-error.ts';
export class ValidationError extends taggedError('ValidationError') {}
export class MissingReferenceError extends taggedError('MissingReferenceError') {}
export class GenerationNotReadyError extends taggedError('GenerationNotReadyError') {}
export type DomainError =
  | ValidationError
  | MissingReferenceError
  | GenerationNotReadyError;
