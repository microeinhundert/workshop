import { Array, Predicate, Schema } from 'effect';

import type { LockLook } from '#src/features/codegraph/model/codegraph-lock.ts';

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

/**
 * The tags of the outcomes of a look at a lock.
 */
const LOCK_TAGS = Array.make('Gone', 'Held', 'Unknown');

/**
 * Whether a value is one of the outcomes of a look at a lock.
 */
const isLockLook = (input: unknown): input is LockLook => {
  return Array.some(LOCK_TAGS, (tag) => {
    return Predicate.isTagged(input, tag);
  });
};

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
  failure: Schema.declare(Schema.is(CodeGraphSyncFailed), {
    title: 'a CodeGraphSyncFailed',
  }),
  lock: Schema.declare(isLockLook, {
    title: 'a LockLook',
  }),
}) {}
