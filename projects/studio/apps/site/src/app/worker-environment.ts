import type { D1Database } from '@cloudflare/workers-types';

import type { ObjectBucket } from '#src/shared/api/object-bucket.ts';

/**
 * The Worker bindings of one request: the storage bucket for image bytes, the D1 database for records and the
 * secrets and settings `Config` reads, such as `CREDENTIAL_ENCRYPTION_KEY`, `MIGRATION_TOKEN` and
 * `WIKIMEDIA_USER_AGENT`, `OPENVERSE_CLIENT_ID`, `OPENVERSE_CLIENT_SECRET`, `FLICKR_API_KEY` and
 * `FLICKR_KEY_USE_CONFIRMED`, and `STUDIO_ORIGIN`, the origin of the MCP Apps widget's frame. The hosting manifest declares
 * `DB`; tests replace the database opener and bind none.
 */
export interface Environment {
  readonly BUCKET: ObjectBucket;
  readonly CREDENTIAL_ENCRYPTION_KEY?: string;
  readonly DB?: D1Database;
  readonly FLICKR_API_KEY?: string;
  readonly FLICKR_KEY_USE_CONFIRMED?: string;
  readonly MIGRATION_TOKEN?: string;
  readonly OPENVERSE_CLIENT_ID?: string;
  readonly OPENVERSE_CLIENT_SECRET?: string;
  readonly STUDIO_ORIGIN?: string;
  readonly WIKIMEDIA_USER_AGENT?: string;
}
