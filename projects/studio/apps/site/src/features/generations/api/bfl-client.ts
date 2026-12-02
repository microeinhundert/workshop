import { Duration, Effect, Schedule } from 'effect';
import { HttpClient } from 'effect/http';

import { unexpectedRedirect } from '#src/features/generations/api/bfl-url-guard.ts';
import { isRedirectStatus } from '#src/shared/api/http-status.ts';
import { outboundClient } from '#src/shared/api/outbound-http-client.ts';
import { BflError, BflRequestFailed } from '#src/shared/model/bfl-failures.ts';

/**
 * Retries of an idempotent read (key verification, result download) after a transient failure or response
 * (408, 429, 5xx), backing off exponentially and honoring `Retry-After`; each call's deadline still bounds the
 * whole attempt. Paid submissions are never retried, and status polls are repeated by the polling schedule.
 */
const TRANSIENT_RETRY = {
  schedule: Schedule.exponential(Duration.millis(100)),
  times: 2,
};

/**
 * The failure of a BFL call whose request could not be completed; the same request may be resumed.
 */
const requestFailed = (cause: unknown) => {
  return BflError.make({
    cause,
    message: 'BFL request failed; resume the same request',
    reason: BflRequestFailed.make(),
  });
};

/**
 * BFL's HTTP client: transport failures become `BflError`s, and redirects are refused before their response is
 * used, so the key header never leaves for another host.
 */
const bflClient = <Failure, Requirements>(client: HttpClient.HttpClient.With<Failure, Requirements>) => {
  return client.pipe(
    HttpClient.transformResponse(Effect.mapError(requestFailed)),
    HttpClient.filterOrFail((response) => {
      return !isRedirectStatus(response.status);
    }, unexpectedRedirect),
  );
};

/**
 * The two BFL clients on the given HTTP client: one for calls sent exactly once (paid submissions and status polls)
 * and one for idempotent reads, which retries transient failures.
 */
export const bflClients = (client: HttpClient.HttpClient) => {
  const outbound = outboundClient(client);

  return {
    client: bflClient(outbound),
    retryingClient: bflClient(HttpClient.retryTransient(outbound, TRANSIENT_RETRY)),
  };
};
