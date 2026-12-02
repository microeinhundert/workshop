import { Effect, Schema } from 'effect';

import { FAILURE_FIELDS } from '#src/shared/model/failure-fields.ts';

/**
 * Failure fields whose message defaults to a fixed text, for errors raised without a specific message.
 */
const fixedMessageFields = (message: string) => {
  return {
    ...FAILURE_FIELDS,
    message: Schema.String.pipe(Schema.withConstructorDefault(Effect.succeed(message))),
  };
};

/**
 * The request carries no authenticated ChatGPT user.
 */
export class AuthenticationError extends Schema.TaggedError<
  AuthenticationError,
  {
    readonly brand: unique symbol;
  }
>()('AuthenticationError', FAILURE_FIELDS) {}

/**
 * A cross-origin or non-POST write was rejected.
 */
export class ForbiddenError extends Schema.TaggedError<
  ForbiddenError,
  {
    readonly brand: unique symbol;
  }
>()('ForbiddenError', fixedMessageFields('Forbidden')) {}

/**
 * A submitted form is larger than the Studio reads: it has too many parts or files, or a part that is too large.
 */
export class FormTooLargeError extends Schema.TaggedError<
  FormTooLargeError,
  {
    readonly brand: unique symbol;
  }
>()('FormTooLargeError', fixedMessageFields('The submitted form is too large')) {}

/**
 * Every failure the inbound adapters raise themselves.
 */
export type InboundFailure = AuthenticationError | ForbiddenError | FormTooLargeError;
