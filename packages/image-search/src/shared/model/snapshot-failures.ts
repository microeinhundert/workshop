import { Schema } from 'effect';

import { SnapshotProviderNameSchema } from '#src/shared/model/snapshot-id.ts';

/**
 * Why a provider could not answer: a setting it needs is missing (`configuration`), it could not be reached or
 * answered with an error (`unavailable`), it asked the finder to slow down (`rate-limited`), or its answer could not be
 * read (`invalid-response`).
 */
export const SnapshotProviderFailureReasonSchema = Schema.Literals(['configuration', 'invalid-response', 'rate-limited', 'unavailable']);

/**
 * A provider could not answer a search; the message names the provider and, for a missing setting, the setting.
 */
export class SnapshotProviderError extends Schema.TaggedError<
  SnapshotProviderError,
  {
    readonly brand: unique symbol;
  }
>()('SnapshotProviderError', {
  message: Schema.String,
  provider: SnapshotProviderNameSchema,
  reason: SnapshotProviderFailureReasonSchema,
}) {}

/**
 * A cursor the finder did not issue: a client passed back text that is not a search cursor.
 */
export class SnapshotCursorError extends Schema.TaggedError<
  SnapshotCursorError,
  {
    readonly brand: unique symbol;
  }
>()('SnapshotCursorError', {
  message: Schema.String,
}) {}
