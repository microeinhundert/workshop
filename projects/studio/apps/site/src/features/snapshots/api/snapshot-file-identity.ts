import { COMMONS_IMAGE_HOSTS } from '@microeinhundert/studio-image-search/features/commons/model/commons-image-hosts.ts';
import { Array, Config, Effect, Function, Option, pipe, Result, Schema } from 'effect';
import { HttpClientRequest, Url } from 'effect/http';

import { SnapshotDownloadConfigurationError } from '#src/shared/model/snapshot-download-failures.ts';

/**
 * The setting that holds the identifying user agent Wikimedia asks every client for, the one the Commons provider's
 * requests carry.
 */
const USER_AGENT_SETTING = 'WIKIMEDIA_USER_AGENT';

/**
 * A user agent a header can carry: printable ASCII only.
 */
const UserAgentSchema = Schema.NonEmptyString.check(Schema.isPattern(/^[ -~]+$/u));

/**
 * The identifying user agent from the settings, or none when it is not set: a download is then sent without it. A
 * setting that is present but unusable (an empty value counts as not set, as `ConfigProvider` reads it), or a settings
 * source that cannot be read, fails with an error that names the setting, so it surfaces instead of turning into a
 * refusal from Wikimedia later.
 */
const wikimediaUserAgent = Config.option(Config.schema(UserAgentSchema, USER_AGENT_SETTING)).pipe(
  Effect.mapError((cause) => {
    return SnapshotDownloadConfigurationError.make({
      cause,
      message: `Set ${USER_AGENT_SETTING} to the user agent that identifies this Studio to Wikimedia`,
    });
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
