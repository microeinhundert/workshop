import { Schema } from 'effect';

import { LockLookSchema } from '#src/features/codegraph/model/codegraph-lock.ts';

/**
 * A sync of CodeGraph's index that failed: its command could not be run, failed or took too long, at a session start,
 * before a `codegraph_explore` call or at a stop. The codegraph Policy turns it into context that tells the agent to
 * sync by hand.
 */
export class CodeGraphSyncFailed extends Schema.TaggedError<
  CodeGraphSyncFailed,
  {
    readonly brand: unique symbol;
  }
>()('CodeGraphSyncFailed', {
  message: Schema.String,
}) {}

/**
 * A sync of CodeGraph's index that failed for good: its last `failure`, and how the index's `lock` stood afterwards,
 * once the kit had cleared a stale one where it could (`syncClearingStaleLock`). The notes of the session start,
 * `codegraph_explore` and the stop word themselves by the lock: a live holder is named, never advised against with
 * `codegraph unlock`.
 */
export class CodeGraphSyncUnresolved extends Schema.TaggedError<
  CodeGraphSyncUnresolved,
  {
    readonly brand: unique symbol;
  }
>()('CodeGraphSyncUnresolved', {
  failure: CodeGraphSyncFailed,
  lock: LockLookSchema,
}) {}
