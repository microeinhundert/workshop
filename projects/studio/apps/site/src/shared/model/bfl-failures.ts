import { Schema } from 'effect';

import { FAILURE_FIELDS } from '#src/shared/model/failure-fields.ts';

/**
 * BFL refused the API key.
 */
export class BflKeyRejected extends Schema.TaggedError<
  BflKeyRejected,
  {
    readonly brand: unique symbol;
  }
>()('BflKeyRejected', {}) {}

/**
 * A BFL request could not be sent or did not succeed.
 */
export class BflRequestFailed extends Schema.TaggedError<
  BflRequestFailed,
  {
    readonly brand: unique symbol;
  }
>()('BflRequestFailed', {}) {}

/**
 * A BFL submission failed before its request was sent, so BFL began no paid work.
 */
export class BflNotSent extends Schema.TaggedError<
  BflNotSent,
  {
    readonly brand: unique symbol;
  }
>()('BflNotSent', {}) {}

/**
 * A finished BFL result could not be fetched because its delivery URL expired or BFL no longer holds the file, so the
 * image is lost and BFL charges nothing more for it.
 */
export class BflResultExpired extends Schema.TaggedError<
  BflResultExpired,
  {
    readonly brand: unique symbol;
  }
>()('BflResultExpired', {}) {}

/**
 * A BFL call exceeded its deadline.
 */
export class BflTimedOut extends Schema.TaggedError<
  BflTimedOut,
  {
    readonly brand: unique symbol;
  }
>()('BflTimedOut', {}) {}

/**
 * BFL answered with a response Studio cannot use: malformed, redirected, oversized or from an unknown host.
 */
export class BflResponseInvalid extends Schema.TaggedError<
  BflResponseInvalid,
  {
    readonly brand: unique symbol;
  }
>()('BflResponseInvalid', {}) {}

/**
 * A call to the BFL image provider failed, for one of the provider reasons.
 */
export class BflError extends Schema.TaggedError<
  BflError,
  {
    readonly brand: unique symbol;
  }
>()('BflError', {
  ...FAILURE_FIELDS,
  reason: Schema.Union([BflKeyRejected, BflNotSent, BflRequestFailed, BflResultExpired, BflTimedOut, BflResponseInvalid]),
}) {}
