import { Duration } from 'effect';

/**
 * How long a response whose URL names its version stays fresh: a year, the longest lifetime caches honour.
 */
const VERSIONED_LIFETIME = Duration.toSeconds(Duration.days(365));

/**
 * A user's own response that never changes under its URL, such as a preview whose URL names its version: only the
 * user's browser keeps it, for good. A `Cache-Control` value.
 */
export const PRIVATE_IMMUTABLE = `private, max-age=${VERSIONED_LIFETIME}, immutable`;

/**
 * A response for everyone that never changes under its URL, such as a built asset whose name carries its hash: any
 * cache keeps it, for good. A `Cache-Control` value.
 */
export const PUBLIC_IMMUTABLE = `public, max-age=${VERSIONED_LIFETIME}, immutable`;

/**
 * A user's own response that no cache keeps: a page, a download, a redirect after a form. A `Cache-Control` value.
 */
export const PRIVATE_UNCACHED = 'private, no-store';

/**
 * A response no cache keeps, whoever it is for: an error, a not-found, an asset served unversioned. A `Cache-Control`
 * value.
 */
export const UNCACHED = 'no-store';
