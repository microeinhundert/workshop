import type { D1Database } from '@cloudflare/workers-types';

import type { ObjectBucket } from '#src/shared/api/object-bucket.ts';

/**
 * The Worker bindings of one request: the storage bucket, the D1 database and the secrets and settings `Config`
 * reads.
 */
export interface Environment {
  /**
   * The storage bucket for image bytes.
   */
  readonly BUCKET: ObjectBucket;
  /**
   * The secret that seals stored provider credentials.
   */
  readonly CREDENTIAL_ENCRYPTION_KEY?: string;
  /**
   * The D1 database for records, which the hosting manifest declares; tests replace the database opener and bind
   * none.
   */
  readonly DB?: D1Database;
  /**
   * The secret Flickr API key.
   */
  readonly FLICKR_API_KEY?: string;
  /**
   * The setting the operator sets to `true` to confirm that the Flickr key's terms permit this use.
   */
  readonly FLICKR_KEY_USE_CONFIRMED?: string;
  /**
   * The secret token of the operator endpoints, which are off without it.
   */
  readonly MIGRATION_TOKEN?: string;
  /**
   * The client id of a registered Openverse client.
   */
  readonly OPENVERSE_CLIENT_ID?: string;
  /**
   * The client secret of a registered Openverse client.
   */
  readonly OPENVERSE_CLIENT_SECRET?: string;
  /**
   * The DSN of the Sentry project that receives each request's spans, logs and defects; without it nothing is sent.
   */
  readonly SENTRY_DSN?: string;
  /**
   * The Sentry environment attached to the request's traces, logs and errors.
   */
  readonly SENTRY_ENVIRONMENT?: string;
  /**
   * The origin of the MCP Apps widget's frame, a setting `Config` reads.
   */
  readonly STUDIO_ORIGIN?: string;
  /**
   * The identifying user agent Wikimedia asks every client for, which the Commons provider's requests carry.
   */
  readonly WIKIMEDIA_USER_AGENT?: string;
}
