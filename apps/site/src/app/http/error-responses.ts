import { type Record, Schema } from 'effect';
import { HttpServerResponse } from 'effect/http';
import { SuperHeaders } from 'remix/headers';

import { UNCACHED } from '#src/app/http/cache-policies.ts';
import type { InboundFailure } from '#src/app/http/inbound-failures.ts';
import { FAILURE_FIELDS } from '#src/shared/model/failure-fields.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * Options of every API, error and not-found response: intermediaries must not cache it.
 * Studio only answers with acyclic data without BigInts, which `HttpServerResponse.jsonUnsafe` always serializes.
 */
export const UNCACHED_RESPONSE_OPTIONS = {
  headers: new SuperHeaders({
    cacheControl: UNCACHED,
  }),
};

/**
 * HTTP status of every typed failure. Listing every tag makes a new failure a compile-time error until its
 * status is chosen.
 */
const ERROR_STATUSES: Record.ReadonlyRecord<(InboundFailure | StudioFailure)['_tag'], number> = {
  AttachmentError: 400,
  AuthenticationError: 401,
  BflError: 502,
  ConnectionRequiredError: 409,
  CorrectionBudgetSpentError: 409,
  CredentialConfigurationError: 500,
  ForbiddenError: 403,
  GenerationNotReadyError: 409,
  MigrationConfigurationError: 500,
  MissingReferenceError: 400,
  NotFoundError: 404,
  OperationError: 503,
  PreviewUnavailableError: 503,
  ResultUnavailableError: 404,
  SchemaUpdatingError: 503,
  StorageConflictError: 409,
  ValidationError: 400,
};

/**
 * The HTTP status of a typed failure.
 */
export const failureStatus = (tag: (InboundFailure | StudioFailure)['_tag']) => {
  return ERROR_STATUSES[tag];
};

/**
 * The JSON body of an error response: the failure's message, and for an unexpected failure the request id its report
 * is correlated by. It has no transformations, so a value it makes is already its JSON form; answering stays
 * synchronous for the Remix callbacks (`cop`'s `onDeny`, `requireAuth`'s `onFailure`) that need a response at once.
 */
export const ErrorBodySchema = Schema.Struct({
  error: FAILURE_FIELDS.message,
  requestId: Schema.optionalKey(Schema.String),
});

/**
 * A JSON error response with the given status and a body made by {@link ErrorBodySchema}.
 */
export const errorBodyResponse = (body: typeof ErrorBodySchema.Type, status: number) => {
  return HttpServerResponse.setStatus(HttpServerResponse.jsonUnsafe(ErrorBodySchema.make(body), UNCACHED_RESPONSE_OPTIONS), status);
};

/**
 * Maps every typed inbound and Studio failure to its HTTP response: its status with a JSON error body.
 */
export const errorResponse = (error: InboundFailure | StudioFailure) => {
  return errorBodyResponse(
    {
      error: error.message,
    },
    failureStatus(error._tag),
  );
};

/**
 * The web response of a typed failure, for the Remix side of the Worker.
 */
export const failureResponse = (error: InboundFailure | StudioFailure) => {
  return error.pipe(errorResponse, HttpServerResponse.toWeb);
};

/**
 * The plain-text 404 of every path, script or file the Worker does not serve.
 */
export const notFoundResponse = () => {
  return HttpServerResponse.toWeb(
    HttpServerResponse.text('Not found', {
      ...UNCACHED_RESPONSE_OPTIONS,
      status: 404,
    }),
  );
};
