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
 * The photograph's licence is unknown: the provider states none, states two that disagree, or names one the finder
 * cannot classify. Its reuse rights cannot be established, so nothing is downloaded.
 */
export class LicenceUnknown extends Schema.TaggedError<
  LicenceUnknown,
  {
    readonly brand: unique symbol;
  }
>()('LicenceUnknown', {}) {}

/**
 * The photograph's licence is known but does not permit the use the person chose, such as a noncommercial licence for a
 * commercial use, or a no-derivatives licence for a composition.
 */
export class LicenceNotPermitted extends Schema.TaggedError<
  LicenceNotPermitted,
  {
    readonly brand: unique symbol;
  }
>()('LicenceNotPermitted', {}) {}

/**
 * The provider states restrictions on reusing the photograph (`personality`, `trademarked`), which the finder neither
 * judges nor circumvents; they are kept to be named.
 */
export class ProviderRestricted extends Schema.TaggedError<
  ProviderRestricted,
  {
    readonly brand: unique symbol;
  }
>()('ProviderRestricted', {
  restrictions: Schema.Array(Schema.String),
}) {}

/**
 * Why a photograph's reuse rights keep it from being downloaded, as one of the reason classes.
 */
export const SnapshotRightsRefusalSchema = Schema.Union([LicenceUnknown, LicenceNotPermitted, ProviderRestricted]);

/**
 * Why a photograph's reuse rights keep it from being downloaded, as {@link SnapshotRightsRefusalSchema} decodes it.
 */
export type SnapshotRightsRefusal = typeof SnapshotRightsRefusalSchema.Type;

/**
 * Why the provider's original cannot be downloaded though the rights allow the photograph: the provider names no
 * original (`not-offered`), names one on a host the finder does not fetch from (`host-not-allowed`), holds it in a format
 * outside the allowed ones (`format-unsupported`), or states a size over the cap (`too-large`).
 */
export class OriginalUnavailable extends Schema.TaggedError<
  OriginalUnavailable,
  {
    readonly brand: unique symbol;
  }
>()('OriginalUnavailable', {
  why: Schema.Literals(['not-offered', 'host-not-allowed', 'format-unsupported', 'too-large']),
}) {}

/**
 * Why a download is refused before any byte is fetched: the rights, or the original's availability.
 */
export const SnapshotDownloadRefusalSchema = Schema.Union([LicenceUnknown, LicenceNotPermitted, ProviderRestricted, OriginalUnavailable]);

/**
 * Why a download is refused before any byte is fetched, as {@link SnapshotDownloadRefusalSchema} decodes it.
 */
export type SnapshotDownloadRefusal = typeof SnapshotDownloadRefusalSchema.Type;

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
