import { SnapshotProviderFailureReasonSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-failures.ts';
import { SnapshotProviderNameSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { ErrorReporter, Schema } from 'effect';

import { FAILURE_FIELDS } from '#src/shared/model/failure-fields.ts';

/**
 * A snapshot provider could not answer the gallery's search or the detail of a snapshot: a setting it needs is missing,
 * it could not be reached, it asked to slow down, or its answer could not be read. The message names the provider, and
 * a missing setting.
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
}) {
  /**
   * What the error reporters log of the failure besides its tag: the provider and the reason's tag, never the cause.
   */
  override get [ErrorReporter.attributes]() {
    return {
      provider: this.provider,
      reason: this.reason._tag,
    };
  }
}
