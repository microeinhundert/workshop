import { Schema } from 'effect';

/**
 * Declares a schema-backed, yieldable tagged error class; it is `Schema.TaggedError` itself.
 * The alias avoids an `…Error(…)` call in class heritage, which `unicorn/throw-new-error` mistakes for an
 * error constructed without `new`.
 */
export const TaggedFailure = Schema.TaggedError;

/**
 * Fields every Studio failure carries: a message fit for the user and, optionally, the underlying cause.
 */
export const FAILURE_FIELDS = {
  cause: Schema.optional(Schema.Defect()),
  message: Schema.String,
};

/**
 * Input that breaks a domain rule, such as a malformed identifier or an over-long prompt.
 */
export class ValidationError extends TaggedFailure<ValidationError>()('ValidationError', FAILURE_FIELDS) {}

/**
 * A draft lacks an image the requested operation needs.
 */
export class MissingReferenceError extends TaggedFailure<MissingReferenceError>()('MissingReferenceError', FAILURE_FIELDS) {}

/**
 * A generation has not finished, so its result cannot be used yet.
 */
export class GenerationNotReadyError extends TaggedFailure<GenerationNotReadyError>()('GenerationNotReadyError', FAILURE_FIELDS) {}

/**
 * Every failure a domain rule can raise.
 */
export type DomainError = GenerationNotReadyError | MissingReferenceError | ValidationError;
