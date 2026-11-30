import { Schema } from 'effect';

import { ServerOnlyCause } from '#src/shared/model/failure-cause.ts';
import { SnapshotIdSchema, SnapshotProviderNameSchema } from '#src/shared/model/snapshot-id.ts';

/**
 * A setting the provider needs is missing.
 */
export class ProviderNotConfigured extends Schema.TaggedError<
  ProviderNotConfigured,
  {
    readonly brand: unique symbol;
  }
>()('ProviderNotConfigured', {}) {}

/**
 * The provider could not be reached, did not answer in time or answered with an error.
 */
export class ProviderUnavailable extends Schema.TaggedError<
  ProviderUnavailable,
  {
    readonly brand: unique symbol;
  }
>()('ProviderUnavailable', {}) {}

/**
 * The provider asked the finder to slow down, with the seconds to wait when it said so.
 */
export class ProviderRateLimited extends Schema.TaggedError<
  ProviderRateLimited,
  {
    readonly brand: unique symbol;
  }
>()('ProviderRateLimited', {
  retryAfter: Schema.optionalKey(Schema.Int),
}) {}

/**
 * The provider's answer could not be read.
 */
export class ProviderResponseInvalid extends Schema.TaggedError<
  ProviderResponseInvalid,
  {
    readonly brand: unique symbol;
  }
>()('ProviderResponseInvalid', {}) {}

/**
 * Why a provider could not answer, as one of the reason classes.
 */
export const SnapshotProviderFailureReasonSchema = Schema.Union([ProviderNotConfigured, ProviderUnavailable, ProviderRateLimited, ProviderResponseInvalid]);

/**
 * Why a provider could not answer, as {@link SnapshotProviderFailureReasonSchema} decodes it.
 */
export type SnapshotProviderFailureReason = typeof SnapshotProviderFailureReasonSchema.Type;

/**
 * A provider could not answer a search; the message names the provider and, for a missing setting, the setting. The
 * cause stays on the server.
 */
export class SnapshotProviderError extends Schema.TaggedError<
  SnapshotProviderError,
  {
    readonly brand: unique symbol;
  }
>()('SnapshotProviderError', {
  cause: ServerOnlyCause,
  message: Schema.String,
  provider: SnapshotProviderNameSchema,
  reason: SnapshotProviderFailureReasonSchema,
}) {}

/**
 * The provider holds no photograph under the id asked for: the page does not exist, is no image, or has no preview the
 * finder may show. The message names the id; the cause stays on the server.
 */
export class SnapshotNotFoundError extends Schema.TaggedError<
  SnapshotNotFoundError,
  {
    readonly brand: unique symbol;
  }
>()('SnapshotNotFoundError', {
  cause: ServerOnlyCause,
  id: SnapshotIdSchema,
  message: Schema.String,
}) {}

/**
 * A cursor the finder did not issue: a client passed back text that is not a search cursor. The cause stays on the
 * server.
 */
export class SnapshotCursorError extends Schema.TaggedError<
  SnapshotCursorError,
  {
    readonly brand: unique symbol;
  }
>()('SnapshotCursorError', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {}
