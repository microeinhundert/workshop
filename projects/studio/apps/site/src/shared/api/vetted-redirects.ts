import { Effect, Exit, Option, type Result, Scope } from 'effect';
import { Headers, type HttpClient, HttpClientResponse } from 'effect/http';

import { domain } from '#src/shared/lib/domain-effect.ts';

/**
 * How a download follows redirects: the most hops, the vetting of every target (its `Location` resolved against the URL
 * that answered with it, failing with a refusal) and the failure of a redirect that has no target or comes past the hop
 * limit.
 */
export interface RedirectPolicy<Failure, Refusal = Failure> {
  readonly httpFailure: (response: HttpClientResponse.HttpClientResponse) => Failure;
  readonly maxRedirects: number;
  readonly vet: (url: string, base?: string) => Result.Result<string, Refusal>;
}

/**
 * The HTTP client a vetted download runs on: it fails with the download's own failures and answers redirects instead of
 * following them.
 */
export type VettedClient<Failure> = HttpClient.HttpClient.With<Failure, Scope.Scope>;

/**
 * One request of a download: the URL asked for and how many more redirects may follow it.
 */
interface Hop {
  readonly redirectsLeft: number;
  readonly url: string;
}

/**
 * The vetted target of a redirect: its `Location` resolved against the URL that answered with it and checked by the
 * policy. A redirect without a target, or one past the hop limit, fails with the policy's HTTP failure.
 */
const redirectTarget = <Failure, Refusal>(policy: RedirectPolicy<Failure, Refusal>, response: HttpClientResponse.HttpClientResponse, hop: Hop) => {
  const location = Headers.get(response.headers, 'location');

  if (hop.redirectsLeft === 0 || Option.isNone(location)) {
    return Effect.fail(policy.httpFailure(response));
  }

  return domain(() => {
    return policy.vet(location.value, hop.url);
  });
};

/**
 * Requests a URL, following each redirect to a target the policy allows, up to the hop limit. Each hop's response lives
 * in its own scope, forked from the scope the download runs in, which a redirect closes before the next hop so only the
 * final response stays open.
 */
const requestFollowing = Effect.fnUntraced(function* <Failure, Refusal>(client: VettedClient<Failure>, policy: RedirectPolicy<Failure, Refusal>, hop: Hop): Effect.fn.Return<HttpClientResponse.HttpClientResponse, Failure | Refusal, Scope.Scope> {
  const scope = yield* Scope.Scope;
  const hopScope = yield* Scope.fork(scope);
  const response = yield* client.get(hop.url).pipe(Scope.provide(hopScope));

  return yield* HttpClientResponse.matchStatus(response, {
    '3xx': Effect.fnUntraced(function* (redirect) {
      const target = yield* redirectTarget(policy, redirect, hop);
      yield* Scope.close(hopScope, Exit.void);

      return yield* requestFollowing(client, policy, {
        redirectsLeft: hop.redirectsLeft - 1,
        url: target,
      });
    }),
    orElse: Effect.succeed<HttpClientResponse.HttpClientResponse>,
  });
});

/**
 * Checks a URL with the policy and requests it, following only redirects whose every hop the policy allows, so a
 * redirect never leads to a host or address the policy refuses.
 */
export const requestVetted = Effect.fnUntraced(function* <Failure, Refusal>(client: VettedClient<Failure>, policy: RedirectPolicy<Failure, Refusal>, url: string) {
  const vetted = yield* domain(() => {
    return policy.vet(url);
  });

  return yield* requestFollowing(client, policy, {
    redirectsLeft: policy.maxRedirects,
    url: vetted,
  });
});
