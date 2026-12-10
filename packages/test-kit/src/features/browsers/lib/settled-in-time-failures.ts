import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * A Playwright wait rejected: its time ran out, or the page or browser it waited on failed.
 */
export class WaitRejected extends Schema.TaggedError<
  WaitRejected,
  {
    readonly brand: unique symbol;
  }
>()('WaitRejected', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {}

/**
 * A Playwright wait on a page gave up at its own timeout: the message names the page, what it waited for and how long.
 */
export class WaitTimedOut extends Schema.TaggedError<
  WaitTimedOut,
  {
    readonly brand: unique symbol;
  }
>()('WaitTimedOut', {
  message: Schema.String,
}) {}
