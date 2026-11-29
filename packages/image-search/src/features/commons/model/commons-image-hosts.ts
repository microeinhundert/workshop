import { Array, Option, pipe } from 'effect';

/**
 * The hosts Commons serves files and previews from, which the gallery's pages allow by exact host in `img-src`.
 */
export const COMMONS_IMAGE_HOSTS: readonly string[] = ['thumb.wikimedia.org', 'upload.wikimedia.org'];

/**
 * The host of an HTTPS address.
 */
const HTTPS_HOST = /^https:\/\/([^/?#:]+)(?:[/?#]|$)/u;

/**
 * Whether an address is an HTTPS address on one of {@link COMMONS_IMAGE_HOSTS}.
 */
export const isCommonsImageUrl = (url: string) => {
  return pipe(
    Option.fromNullOr(HTTPS_HOST.exec(url)),
    Option.flatMap(Array.get(1)),
    Option.exists((host) => {
      return Array.contains(COMMONS_IMAGE_HOSTS, host);
    }),
  );
};
