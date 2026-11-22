import type { D1Database } from '@cloudflare/workers-types';

import type { ObjectBucket } from '#src/shared/api/object-bucket.ts';

/**
 * The Worker bindings of one request: the storage bucket for image bytes, the D1 database for records and the
 * secrets `Config` reads, such as `CREDENTIAL_ENCRYPTION_KEY` and `MIGRATION_TOKEN`. The hosting manifest declares
 * `DB`; tests replace the database opener and bind none.
 */
export interface Environment {
  readonly BUCKET: ObjectBucket;
  readonly CREDENTIAL_ENCRYPTION_KEY?: string;
  readonly DB?: D1Database;
  readonly MIGRATION_TOKEN?: string;
}
