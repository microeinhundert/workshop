import { Schema } from 'effect';

import { PidSchema } from '#src/shared/model/pid.ts';

/**
 * How the lock file of a CodeGraph index stands when `lockLook` looks at it, without touching it:
 *
 * - `Held`: the process it names, `pid`, lives, as the CodeGraph MCP server's does; `codegraph unlock` would break the
 *   lock (it removes a lock without asking whether the holder lives).
 * - `Gone`: the process it names is gone, so the lock is stale and `codegraph unlock` may remove it.
 * - `Unknown`: the lock file is gone, cannot be read or names no process, or the look itself failed.
 */
export const LockLookSchema = Schema.TaggedUnion({
  Gone: {},
  Held: {
    pid: PidSchema,
  },
  Unknown: {},
});

/**
 * How the lock file of a CodeGraph index stands.
 */
export type LockLook = typeof LockLookSchema.Type;
