import { Array, Function, pipe, Predicate, Result, String } from 'effect';
import { Url } from 'effect/http';

/**
 * The hosts Commons serves files and previews from, which the gallery's pages allow by exact host in `img-src`.
 */
export const COMMONS_IMAGE_HOSTS: readonly string[] = ['thumb.wikimedia.org', 'upload.wikimedia.org'];

/**
 * The host Commons serves the original uploads from, byte for byte with their embedded metadata; its other image host
 * renders scaled previews.
 */
const COMMONS_ORIGINAL_HOSTS: readonly string[] = ['upload.wikimedia.org'];

/**
 * The host Flickr serves its photographs from, which the gallery's pages allow by exact host in `img-src` only while
 * the Flickr adapter is on.
 */
export const FLICKR_IMAGE_HOSTS: readonly string[] = ['live.staticflickr.com'];

/**
 * The hosts Openverse serves previews from, which the gallery's pages allow by exact host in `img-src`: the API's own
 * thumbnail endpoint, which proxies the provider's file.
 */
export const OPENVERSE_IMAGE_HOSTS: readonly string[] = ['api.openverse.org'];

/**
 * The hosts the finder fetches a provider's original from: the Commons upload host, Flickr's photo host and the
 * Openverse host, each as its adapter allows it. An original a provider holds anywhere else, such as one Openverse
 * lists on a third party's host, is never fetched.
 */
export const SNAPSHOT_ORIGINAL_HOSTS: readonly string[] = [...COMMONS_ORIGINAL_HOSTS, ...FLICKR_IMAGE_HOSTS, ...OPENVERSE_IMAGE_HOSTS];

/**
 * The hosts the finder fetches a smaller variant, the provider's own preview, from: the hosts the adapters allow for
 * previews.
 */
export const SNAPSHOT_VARIANT_HOSTS: readonly string[] = [...COMMONS_IMAGE_HOSTS, ...FLICKR_IMAGE_HOSTS, ...OPENVERSE_IMAGE_HOSTS];

/**
 * Whether a URL is HTTPS on the default port.
 */
const isDefaultHttps: Predicate.Predicate<URL> = (url) => {
  return url.protocol === 'https:' && String.isEmpty(url.port);
};

/**
 * Whether a URL carries no user information.
 */
const hasNoUserInformation: Predicate.Predicate<URL> = (url) => {
  return String.isEmpty(url.username + url.password);
};

/**
 * Whether a URL names one of the given hosts.
 */
const isOnAnyHost = (hosts: readonly string[]): Predicate.Predicate<URL> => {
  return (url) => {
    return Array.contains(hosts, url.hostname);
  };
};

/**
 * Whether an address is an HTTPS address on one of the given hosts, with no user information and on the default port.
 */
export const isOnHosts = (hosts: readonly string[], address: string) => {
  return Result.match(Url.fromString(address), {
    onFailure: Function.constFalse,
    onSuccess: pipe(isDefaultHttps, Predicate.and(hasNoUserInformation), Predicate.and(isOnAnyHost(hosts))),
  });
};

/**
 * Whether an address is an HTTPS address on the default port of one of {@link COMMONS_IMAGE_HOSTS}, with no user
 * information.
 */
export const isCommonsImageUrl = (url: string) => {
  return isOnHosts(COMMONS_IMAGE_HOSTS, url);
};

/**
 * Whether an address is an HTTPS address on the default port of one of {@link FLICKR_IMAGE_HOSTS}, with no user
 * information.
 */
export const isFlickrImageUrl = (url: string) => {
  return isOnHosts(FLICKR_IMAGE_HOSTS, url);
};

/**
 * Whether an address is an HTTPS address on the default port of one of {@link OPENVERSE_IMAGE_HOSTS}, with no user
 * information.
 */
export const isOpenverseImageUrl = (url: string) => {
  return isOnHosts(OPENVERSE_IMAGE_HOSTS, url);
};
