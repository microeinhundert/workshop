import { Array, Function, Result, String } from 'effect';
import { Url } from 'effect/http';

/**
 * The hosts Commons serves files and previews from, which the gallery's pages allow by exact host in `img-src`.
 */
export const COMMONS_IMAGE_HOSTS: readonly string[] = ['thumb.wikimedia.org', 'upload.wikimedia.org'];

/**
 * The host Commons serves the original uploads from, byte for byte with their embedded metadata; its other image host
 * renders scaled previews.
 */
export const COMMONS_ORIGINAL_HOSTS: readonly string[] = ['upload.wikimedia.org'];

/**
 * The origins of {@link COMMONS_IMAGE_HOSTS}: HTTPS on the default port.
 */
const COMMONS_IMAGE_ORIGINS = /* @__PURE__ */ Array.map(COMMONS_IMAGE_HOSTS, (host) => {
  return `https://${host}`;
});

/**
 * Whether an address is an HTTPS address on the default port of one of {@link COMMONS_IMAGE_HOSTS}, with no user
 * information.
 */
export const isCommonsImageUrl = (url: string) => {
  return Result.match(Url.fromString(url), {
    onFailure: Function.constFalse,
    onSuccess: (parsed) => {
      return Array.contains(COMMONS_IMAGE_ORIGINS, parsed.origin) && String.isEmpty(parsed.username + parsed.password);
    },
  });
};
