import { type Duration, Effect, Schedule } from 'effect';
import { HttpClient } from 'effect/http';

import { unexpectedRedirect } from '@/features/generations/api/bfl-url-guard';
import { isRedirectStatus, outboundClient } from '@/shared/api/http-client';
import { BflError, BflRequestFailed, BflTimedOut } from '@/shared/model/errors';

/**
 * Retries of an idempotent read (key verification, result download) after a transient failure or response
 * (408, 429, 5xx), backing off exponentially and honoring `Retry-After`; each call's deadline still bounds the
 * whole attempt. Paid submissions are never retried, and status polls are repeated by the polling schedule.
 */
const TRANSIENT_RETRY = { schedule: Schedule.exponential('100 millis'), times: 2 };

/**
 * How long one BFL call may take, and the error message reported when it takes longer.
 */
export interface Deadline {
  readonly duration: Duration.Input;
  readonly message: string;
}

/**
 * The failure of a BFL call whose request could not be completed; the same request may be resumed.
 */
const requestFailed = (cause: unknown) => {
  return BflError.make({ cause, message: 'BFL request failed; resume the same request', reason: BflRequestFailed.make() });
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

  return { client: bflClient(outbound), retryingClient: bflClient(HttpClient.retryTransient(outbound, TRANSIENT_RETRY)) };
};

/**
 * Runs a scoped BFL call and fails with a `BflError` when it exceeds its deadline, so a hanging provider
 * cannot hold a request open. The deadline covers reading and decoding the body, which a client timeout would not.
 */
export const withDeadline = ({ duration, message }: Deadline) => {
  return <Success, Failure, Requirements>(call: Effect.Effect<Success, Failure, Requirements>) => {
    return Effect.scoped(call).pipe(
      Effect.timeoutOrElse({
        duration,
        orElse: () => {
          return Effect.fail(BflError.make({ message, reason: BflTimedOut.make() }));
        },
      }),
    );
  };
};
