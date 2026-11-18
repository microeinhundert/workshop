import { Effect, Schema } from 'effect';

import { FAILURE_FIELDS } from '@/shared/model/domain-errors';

/**
 * Failure fields whose message defaults to a fixed text, for errors raised without a specific message.
 */
const fixedMessageFields = (message: string) => {
  return { ...FAILURE_FIELDS, message: Schema.String.pipe(Schema.withConstructorDefault(Effect.succeed(message))) };
};

/**
 * The request carries no authenticated ChatGPT user.
 */
export class AuthenticationError extends Schema.TaggedError<AuthenticationError>()('AuthenticationError', FAILURE_FIELDS) {}

/**
 * An MCP call names a tool Studio does not offer.
 */
export class UnknownToolError extends Schema.TaggedError<UnknownToolError>()('UnknownToolError', FAILURE_FIELDS) {}

/**
 * An MCP request asks for a resource kind Studio does not serve.
 */
export class UnsupportedResourceError extends Schema.TaggedError<UnsupportedResourceError>()('UnsupportedResourceError', FAILURE_FIELDS) {}

/**
 * A cross-origin or non-POST write was rejected.
 */
export class ForbiddenError extends Schema.TaggedError<ForbiddenError>()('ForbiddenError', fixedMessageFields('Forbidden')) {}

/**
 * The route does not accept the request's HTTP method.
 */
export class MethodNotAllowedError extends Schema.TaggedError<MethodNotAllowedError>()('MethodNotAllowedError', fixedMessageFields('Method not allowed')) {}

/**
 * A download or preview route found nothing to send; the message becomes the plain-text body of the 404.
 */
export class DownloadNotFoundError extends Schema.TaggedError<DownloadNotFoundError>()('DownloadNotFoundError', FAILURE_FIELDS) {}

/**
 * Every failure the inbound adapters raise themselves.
 */
export type InboundFailure = AuthenticationError | DownloadNotFoundError | ForbiddenError | MethodNotAllowedError | UnknownToolError | UnsupportedResourceError;
