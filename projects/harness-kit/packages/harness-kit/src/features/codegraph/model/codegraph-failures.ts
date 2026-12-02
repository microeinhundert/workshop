import { Schema } from 'effect';

/**
 * CodeGraph could not sync its index at session start: its command could not be run, failed or took too long. The
 * codegraph Policy turns it into context that tells the agent to sync by hand.
 */
export class CodeGraphSyncFailed extends Schema.TaggedError<
  CodeGraphSyncFailed,
  {
    readonly brand: unique symbol;
  }
>()('CodeGraphSyncFailed', {
  message: Schema.String,
}) {}
