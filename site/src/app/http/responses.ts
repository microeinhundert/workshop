import type { Record } from 'effect';
import { HttpServerResponse } from 'effect/http';

import type { InboundFailure } from '@/app/http/errors';
import type { StudioFailure } from '@/shared/model/errors';

/**
 * Options of every API, error and not-found response: intermediaries must not cache it.
 * Studio only answers with acyclic data without BigInts, which `HttpServerResponse.jsonUnsafe` always serializes.
 */
export const UNCACHED_RESPONSE_OPTIONS = { headers: { 'cache-control': 'no-store' } };

/**
 * HTTP status of every typed failure. Listing every tag makes a new failure a compile-time error until its
 * status is chosen.
 */
const ERROR_STATUSES: Record.ReadonlyRecord<(InboundFailure | StudioFailure)['_tag'], number> = {
  AttachmentError: 400,
  AuthenticationError: 401,
  BflError: 502,
  ConnectionRequiredError: 409,
  CredentialConfigurationError: 500,
  ForbiddenError: 403,
  GenerationNotReadyError: 409,
  MissingReferenceError: 400,
  NotFoundError: 404,
  OperationError: 503,
  PreviewUnavailableError: 503,
  ResultUnavailableError: 404,
  StorageConflictError: 409,
  ValidationError: 400,
};

/**
 * Maps every typed inbound and Studio failure to its HTTP response: its status with a JSON error body.
 */
export const errorResponse = (error: InboundFailure | StudioFailure) => {
  return HttpServerResponse.setStatus(HttpServerResponse.jsonUnsafe({ error: error.message }, UNCACHED_RESPONSE_OPTIONS), ERROR_STATUSES[error._tag]);
};

/**
 * The web response of a typed failure, for the Remix side of the Worker.
 */
export const failureResponse = (error: InboundFailure | StudioFailure) => {
  return HttpServerResponse.toWeb(errorResponse(error));
};

/**
 * The plain-text 404 of every path, script or file the Worker does not serve.
 */
export const notFoundResponse = () => {
  return HttpServerResponse.toWeb(HttpServerResponse.text('Not found', { ...UNCACHED_RESPONSE_OPTIONS, status: 404 }));
};
