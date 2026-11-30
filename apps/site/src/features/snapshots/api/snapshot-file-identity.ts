import { COMMONS_IMAGE_HOSTS } from '@studio/image-search/features/commons/model/commons-image-hosts.ts';
import { Array, Config, Effect, Function, Option, pipe, Result, Schema } from 'effect';
import { HttpClientRequest, Url } from 'effect/http';

/**
 * The setting that holds the identifying user agent Wikimedia asks every client for, the one the Commons provider's
 * requests carry.
 */
const USER_AGENT_SETTING = 'WIKIMEDIA_USER_AGENT';

/**
 * The identifying user agent from the settings, or none when it is not set: a download is then sent without it.
 */
const wikimediaUserAgent = Config.option(Config.schema(Schema.NonEmptyString, USER_AGENT_SETTING)).pipe(
  Effect.orElseSucceed(() => {
    return Option.none<string>();
  }),
);

/**
 * Whether a request goes to one of the Wikimedia hosts the Commons adapter allows.
 */
const isForWikimedia = (request: HttpClientRequest.HttpClientRequest) => {
  return Result.match(Url.fromString(request.url), {
    onFailure: Function.constFalse,
    onSuccess: (url) => {
      return Array.contains(COMMONS_IMAGE_HOSTS, url.hostname);
    },
  });
};

/**
 * Identifies the Studio to Wikimedia, as its policy asks: a request to a Wikimedia host carries the user agent, also as
 * `Api-User-Agent`, as the Commons provider's requests do. A request to any other host is sent as it is, so the
 * identification never reaches a host that did not ask for it.
 */
export const identifiedRequest = Effect.fnUntraced(function* (request: HttpClientRequest.HttpClientRequest) {
  if (!isForWikimedia(request)) {
    return request;
  }

  const userAgent = yield* wikimediaUserAgent;

  return pipe(
    userAgent,
    Option.match({
      onNone: Function.constant(request),
      onSome: (agent) => {
        return HttpClientRequest.setHeaders(request, {
          'api-user-agent': agent,
          'user-agent': agent,
        });
      },
    }),
  );
});
