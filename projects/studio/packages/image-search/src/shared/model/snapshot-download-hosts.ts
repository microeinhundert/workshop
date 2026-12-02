import { Array, Function, pipe, Predicate, Result, String } from 'effect';
import { Url } from 'effect/http';

import { COMMONS_IMAGE_HOSTS, COMMONS_ORIGINAL_HOSTS } from '#src/features/commons/model/commons-image-hosts.ts';
import { FLICKR_IMAGE_HOSTS } from '#src/features/flickr/model/flickr-image-hosts.ts';
import { OPENVERSE_IMAGE_HOSTS } from '#src/features/openverse/model/openverse-image-hosts.ts';

/**
 * The hosts the finder fetches a provider's original from: the Commons upload host, Flickr's photo host and the
 * Openverse host, each as its adapter allows it. An original a provider holds anywhere else, such as one Openverse lists
 * on a third party's host, is never fetched.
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
