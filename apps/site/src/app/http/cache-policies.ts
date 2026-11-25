import { Duration } from 'effect';
import type { CacheControlInit } from 'remix/headers';

/**
 * How long a response whose URL names its version stays fresh: a year, the longest lifetime caches honour.
 */
const VERSIONED_LIFETIME = Duration.toSeconds(Duration.days(365));

/**
 * A user's own response that never changes under its URL, such as a preview whose URL names its version: only the
 * user's browser keeps it, for good.
 */
export const PRIVATE_IMMUTABLE: CacheControlInit = {
  immutable: true,
  maxAge: VERSIONED_LIFETIME,
  private: true,
};

/**
 * A response for everyone that never changes under its URL, such as a built asset whose name carries its hash: any
 * cache keeps it, for good.
 */
export const PUBLIC_IMMUTABLE: CacheControlInit = {
  immutable: true,
  maxAge: VERSIONED_LIFETIME,
  public: true,
};

/**
 * A user's own response that no cache keeps: a page, a download, a redirect after a form.
 */
export const PRIVATE_UNCACHED: CacheControlInit = {
  noStore: true,
  private: true,
};

/**
 * A response no cache keeps, whoever it is for: an error, a not-found, an asset served unversioned.
 */
export const UNCACHED: CacheControlInit = {
  noStore: true,
};
