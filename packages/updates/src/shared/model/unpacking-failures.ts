import { ProcessUnfinished } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * The disk ran out of room while an archive was unpacked.
 */
export class UnpackingRanOutOfSpace extends Schema.TaggedError<
  UnpackingRanOutOfSpace,
  {
    readonly brand: unique symbol;
  }
>()('UnpackingRanOutOfSpace', {}) {}

/**
 * The program that unpacks refused the archive. The message is what it printed, which may name folders of the person's
 * and is as long as the program likes, so no log holds it.
 */
export class UnpackingRefused extends Schema.TaggedError<
  UnpackingRefused,
  {
    readonly brand: unique symbol;
  }
>()('UnpackingRefused', {
  message: Schema.String,
}) {}

/**
 * The program that unpacks could not be run to its end, and why, which says nothing about the archive.
 */
export class UnpackingUnfinished extends Schema.TaggedError<
  UnpackingUnfinished,
  {
    readonly brand: unique symbol;
  }
>()('UnpackingUnfinished', {
  message: Schema.String,
  reason: ProcessUnfinished.fields.reason,
}) {}
