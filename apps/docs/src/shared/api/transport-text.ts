import { thrownText } from '@microeinhundert/effect-kit';
import { Predicate } from 'effect';
import type { HttpClientError } from 'effect/http';

/**
 * Why a request failed, in words a person can act on: the kind of the failure and what the transport threw (a refused
 * connection, a name that does not resolve, a certificate), never the request itself, whose headers and body stay out.
 */
export const transportText = (reason: HttpClientError.HttpClientErrorReason) => {
  if (Predicate.isUndefined(reason.cause)) {
    return reason._tag;
  }

  return `${reason._tag}: ${thrownText(reason.cause)}`;
};
