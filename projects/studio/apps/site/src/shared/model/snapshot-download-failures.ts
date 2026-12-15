import { SnapshotDownloadRefusalSchema } from '@microeinhundert/studio-image-search';
import { ErrorReporter, Schema } from 'effect';

import { FAILURE_FIELDS } from '#src/shared/model/failure-fields.ts';

/**
 * Studio refused to fetch a snapshot file because its address, or the address a redirect led to, is not allowed: not
 * HTTPS, with user information, on a port other than the default, an IP address or private host, or a host outside the
 * allowlist. The host is kept only when it is safe to report.
 */
export class DownloadUrlRefused extends Schema.TaggedError<
  DownloadUrlRefused,
  {
    readonly brand: unique symbol;
  }
>()('DownloadUrlRefused', {
  host: Schema.optionalKey(Schema.String),
  rejection: Schema.String,
}) {}

/**
 * The provider answered with a file whose media type is outside the allowed ones, or with none.
 */
export class DownloadMediaTypeRefused extends Schema.TaggedError<
  DownloadMediaTypeRefused,
  {
    readonly brand: unique symbol;
  }
>()('DownloadMediaTypeRefused', {}) {}

/**
 * The file is over the size cap, by the size the provider declares or by the bytes that arrived.
 */
export class DownloadTooLarge extends Schema.TaggedError<
  DownloadTooLarge,
  {
    readonly brand: unique symbol;
  }
>()('DownloadTooLarge', {}) {}

/**
 * Why a download is refused as a policy decision: the rights or the original's availability, an address Studio does not
 * fetch, a media type it does not serve or a size over the cap.
 */
export const SnapshotDownloadRefusedReasonSchema = Schema.Union([...SnapshotDownloadRefusalSchema.members, DownloadUrlRefused, DownloadMediaTypeRefused, DownloadTooLarge]);

/**
 * A snapshot download was refused before its bytes were served, and nothing was circumvented: the message says why, and
 * the photograph's source page stays reachable.
 */
export class SnapshotDownloadRefusedError extends Schema.TaggedError<
  SnapshotDownloadRefusedError,
  {
    readonly brand: unique symbol;
  }
>()('SnapshotDownloadRefusedError', {
  ...FAILURE_FIELDS,
  reason: SnapshotDownloadRefusedReasonSchema,
}) {
  /**
   * What the Worker's defect reporter (`defectReporter`) logs of the failure besides its tag, as attributes of its
   * `studio_request_failure` line: the reason's tag, never the cause. The page's reporter logs no attributes.
   */
  override get [ErrorReporter.attributes]() {
    return {
      reason: this.reason._tag,
    };
  }
}

/**
 * The provider answered with a non-success HTTP status, or a redirect Studio does not follow.
 */
export class DownloadHttpFailure extends Schema.TaggedError<
  DownloadHttpFailure,
  {
    readonly brand: unique symbol;
  }
>()('DownloadHttpFailure', {
  status: Schema.Int,
}) {}

/**
 * The provider could not be reached, did not answer in time or broke off while sending the file.
 */
export class DownloadTransportFailed extends Schema.TaggedError<
  DownloadTransportFailed,
  {
    readonly brand: unique symbol;
  }
>()('DownloadTransportFailed', {}) {}

/**
 * A snapshot download could not be completed by the provider: it answered with an error status or a redirect Studio
 * does not follow, or it could not be reached or broke off. Trying again may succeed.
 */
export class SnapshotDownloadFailedError extends Schema.TaggedError<
  SnapshotDownloadFailedError,
  {
    readonly brand: unique symbol;
  }
>()('SnapshotDownloadFailedError', {
  ...FAILURE_FIELDS,
  reason: Schema.Union([DownloadHttpFailure, DownloadTransportFailed]),
}) {
  /**
   * What the Worker's defect reporter (`defectReporter`) logs of the failure besides its tag, as attributes of its
   * `studio_request_failure` line: the reason's tag, never the cause. The page's reporter logs no attributes.
   */
  override get [ErrorReporter.attributes]() {
    return {
      reason: this.reason._tag,
    };
  }
}

/**
 * A setting a snapshot download needs is configured but unusable, such as the Wikimedia user agent: the message names
 * the setting, and the cause stays on the server.
 */
export class SnapshotDownloadConfigurationError extends Schema.TaggedError<
  SnapshotDownloadConfigurationError,
  {
    readonly brand: unique symbol;
  }
>()('SnapshotDownloadConfigurationError', FAILURE_FIELDS) {}
