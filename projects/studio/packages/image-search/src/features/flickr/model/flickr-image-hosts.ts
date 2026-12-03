import { Array, Function, Result, String } from 'effect';
import { Url } from 'effect/http';

/**
 * The host Flickr serves its photographs from, which the gallery's pages allow by exact host in `img-src` only while
 * the Flickr adapter is on.
 */
export const FLICKR_IMAGE_HOSTS: readonly string[] = ['live.staticflickr.com'];

/**
 * The origins of {@link FLICKR_IMAGE_HOSTS}: HTTPS on the default port.
 */
const FLICKR_IMAGE_ORIGINS = /* @__PURE__ */ Array.map(FLICKR_IMAGE_HOSTS, (host) => {
  return `https://${host}`;
});

/**
 * Whether an address is an HTTPS address on the default port of one of {@link FLICKR_IMAGE_HOSTS}, with no user
 * information.
 */
export const isFlickrImageUrl = (url: string) => {
  return Result.match(Url.fromString(url), {
    onFailure: Function.constFalse,
    onSuccess: (parsed) => {
      return Array.contains(FLICKR_IMAGE_ORIGINS, parsed.origin) && String.isEmpty(parsed.username + parsed.password);
    },
  });
};
