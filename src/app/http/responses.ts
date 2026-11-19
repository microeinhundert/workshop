import { Match, type Record } from 'effect';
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
  DownloadNotFoundError: 404,
  ForbiddenError: 403,
  GenerationNotReadyError: 409,
  MethodNotAllowedError: 405,
  MissingReferenceError: 400,
  NotFoundError: 404,
  OperationError: 503,
  PreviewUnavailableError: 503,
  ResultUnavailableError: 404,
  StorageConflictError: 409,
  UnknownToolError: 404,
  UnsupportedResourceError: 404,
  ValidationError: 400,
};

/**
 * Maps every typed inbound and Studio failure to its HTTP response; missing downloads and wrong methods answer
 * with their message as plain text, every other failure with a JSON error body.
 */
export const errorResponse = (error: InboundFailure | StudioFailure) => {
  const status = ERROR_STATUSES[error._tag];

  return Match.value(error).pipe(
    Match.tag('DownloadNotFoundError', 'MethodNotAllowedError', (plain) => {
      return HttpServerResponse.text(plain.message, { status });
    }),
    Match.orElse((failure) => {
      return HttpServerResponse.setStatus(HttpServerResponse.jsonUnsafe({ error: failure.message }, UNCACHED_RESPONSE_OPTIONS), status);
    }),
  );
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
