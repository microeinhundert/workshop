import { taggedError } from '@/shared/lib/tagged-error';

export class ValidationError extends taggedError('ValidationError') {}

export class MissingReferenceError extends taggedError('MissingReferenceError') {}

export class GenerationNotReadyError extends taggedError('GenerationNotReadyError') {}

export type DomainError = GenerationNotReadyError | MissingReferenceError | ValidationError;
