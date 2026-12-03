import { Array, Function, Result, String } from 'effect';
import { Url } from 'effect/http';

/**
 * The hosts Openverse serves previews from, which the gallery's pages allow by exact host in `img-src`: the API's own
 * thumbnail endpoint, which proxies the provider's file.
 */
export const OPENVERSE_IMAGE_HOSTS: readonly string[] = ['api.openverse.org'];

/**
 * The origins of {@link OPENVERSE_IMAGE_HOSTS}: HTTPS on the default port.
 */
const OPENVERSE_IMAGE_ORIGINS = /* @__PURE__ */ Array.map(OPENVERSE_IMAGE_HOSTS, (host) => {
  return `https://${host}`;
});

/**
 * Whether an address is an HTTPS address on the default port of one of {@link OPENVERSE_IMAGE_HOSTS}, with no user
 * information.
 */
export const isOpenverseImageUrl = (url: string) => {
  return Result.match(Url.fromString(url), {
    onFailure: Function.constFalse,
    onSuccess: (parsed) => {
      return Array.contains(OPENVERSE_IMAGE_ORIGINS, parsed.origin) && String.isEmpty(parsed.username + parsed.password);
    },
  });
};
