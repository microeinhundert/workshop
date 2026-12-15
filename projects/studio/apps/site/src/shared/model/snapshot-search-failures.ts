import { SnapshotProviderFailureReasonSchema, SnapshotProviderNameSchema } from '@microeinhundert/studio-image-search';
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
   * What the Worker's defect reporter (`defectReporter`) logs of the failure besides its tag, as attributes of its
   * `studio_request_failure` line: the provider and the reason's tag, never the cause. The page's reporter logs no
   * attributes.
   */
  override get [ErrorReporter.attributes]() {
    return {
      provider: this.provider,
      reason: this.reason._tag,
    };
  }
}
