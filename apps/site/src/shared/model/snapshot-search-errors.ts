import { SnapshotProviderFailureReasonSchema } from '@studio/image-search/shared/model/snapshot-failures.ts';
import { SnapshotProviderNameSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { Schema } from 'effect';

import { FAILURE_FIELDS } from '#src/shared/model/failure-fields.ts';

/**
 * A snapshot provider could not answer the gallery's search: a setting it needs is missing, it could not be reached,
 * it asked to slow down, or its answer could not be read. The message names the provider, and a missing setting.
 */
export class SnapshotSearchError extends Schema.TaggedError<
  SnapshotSearchError,
  {
    readonly brand: unique symbol;
  }
>()('SnapshotSearchError', {
  ...FAILURE_FIELDS,
  provider: SnapshotProviderNameSchema,
  reason: SnapshotProviderFailureReasonSchema,
}) {}
