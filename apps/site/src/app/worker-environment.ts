import type { ObjectBucket } from '@studio/shared/api/object-bucket.ts';

/**
 * The Worker bindings of one request: the storage bucket and the secrets `Config` reads, such as
 * `CREDENTIAL_ENCRYPTION_KEY`.
 */
export interface Environment {
  readonly BUCKET: ObjectBucket;
  readonly CREDENTIAL_ENCRYPTION_KEY?: string;
}
