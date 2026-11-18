import { Schema } from 'effect';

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
export class ValidationError extends Schema.TaggedError<ValidationError, { readonly brand: unique symbol }>()('ValidationError', FAILURE_FIELDS) {}

/**
 * A draft lacks an image the requested operation needs.
 */
export class MissingReferenceError extends Schema.TaggedError<MissingReferenceError, { readonly brand: unique symbol }>()('MissingReferenceError', FAILURE_FIELDS) {}

/**
 * A generation has not finished, so its result cannot be used yet.
 */
export class GenerationNotReadyError extends Schema.TaggedError<GenerationNotReadyError, { readonly brand: unique symbol }>()('GenerationNotReadyError', FAILURE_FIELDS) {}

/**
 * Every failure a domain rule can raise.
 */
export type DomainError = GenerationNotReadyError | MissingReferenceError | ValidationError;
