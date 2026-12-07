import { Data } from 'effect';

/**
 * How the lock file of a CodeGraph index stands when `lockLook` looks at it, without touching it:
 *
 * - `Held`: the process it names, `pid`, lives, as the CodeGraph MCP server's does; `codegraph unlock` would break the
 *   lock (it removes a lock without asking whether the holder lives).
 * - `Gone`: the process it names is gone, so the lock is stale and `codegraph unlock` may remove it.
 * - `Unknown`: the lock file is gone, cannot be read or names no process, or the look itself failed.
 */
export type LockLook = Data.TaggedEnum<{
  readonly Gone: {
    readonly [Key in never]: never;
  };
  readonly Held: {
    readonly pid: number;
  };
  readonly Unknown: {
    readonly [Key in never]: never;
  };
}>;

/**
 * Builds and matches the outcomes of a look at a lock.
 */
export const LockLook = Data.taggedEnum<LockLook>();
