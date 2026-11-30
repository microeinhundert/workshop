import { Effect, Exit, Option, Scope } from 'effect';
import { Headers, type HttpClient, type HttpClientResponse } from 'effect/http';

import { attachmentHttpFailure } from '#src/features/drafts/api/attachment-http-failure.ts';
import { requireWebImageUrl } from '#src/features/drafts/api/web-image-url-policy.ts';
import { isRedirectStatus } from '#src/shared/api/http-status.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import type { AttachmentError } from '#src/shared/model/attachment-failures.ts';

/**
 * Most redirects Studio follows from a web image URL to the image file.
 */
const MAX_REDIRECTS = 3;

/**
 * The HTTP client a web image download runs on: it fails with attachment errors and answers redirects instead of
 * following them.
 */
type WebImageClient = HttpClient.HttpClient.With<AttachmentError, Scope.Scope>;

/**
 * The vetted target of a redirect: its `Location` resolved against the URL that answered with it and checked by the
 * web image URL policy. A redirect without a target, or one past the hop limit, fails with its HTTP diagnostic.
 */
const redirectTarget = (response: HttpClientResponse.HttpClientResponse, url: string, redirectsLeft: number) => {
  const location = Headers.get(response.headers, 'location');

  if (redirectsLeft === 0 || Option.isNone(location)) {
    return response.pipe(attachmentHttpFailure, Effect.fail);
  }

  return domain(() => {
    return requireWebImageUrl(location.value, url);
  });
};

/**
 * Requests a web image URL, following each redirect to a target the web image URL policy allows, up to the hop limit.
 * Each hop's response lives in its own scope, forked from the scope the download runs in, which a redirect closes before the next hop
 * so only the image response stays open.
 */
const requestFollowing = Effect.fnUntraced(function* (client: WebImageClient, url: string, redirectsLeft: number): Effect.fn.Return<HttpClientResponse.HttpClientResponse, AttachmentError, Scope.Scope> {
  const scope = yield* Scope.Scope;
  const hop = yield* Scope.fork(scope);
  const response = yield* client.get(url).pipe(Scope.provide(hop));

  if (!isRedirectStatus(response.status)) {
    return response;
  }

  const target = yield* redirectTarget(response, url, redirectsLeft);
  yield* Scope.close(hop, Exit.void);

  return yield* requestFollowing(client, target, redirectsLeft - 1);
});

/**
 * Checks a public web image URL and requests it, following only redirects whose every hop the policy allows.
 */
export const requestWebImage = Effect.fnUntraced(function* (client: WebImageClient, imageUrl: string) {
  const url = yield* domain(() => {
    return requireWebImageUrl(imageUrl);
  });

  return yield* requestFollowing(client, url, MAX_REDIRECTS);
});
