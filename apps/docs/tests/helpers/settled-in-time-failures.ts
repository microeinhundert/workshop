import { ServerOnlyCause } from '@studio/effect-kit';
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
