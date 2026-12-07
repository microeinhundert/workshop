import { Data } from 'effect';

/**
 * How the lock a sync was turned away by stands once `clearStaleLock` looked at it:
 *
 * - `Cleared`: its process is gone and `codegraph unlock` removed it, so the sync may run again.
 * - `Held`: its process, `pid`, lives, as the CodeGraph MCP server's does; the lock stays, and `codegraph unlock` would
 *   break it (it removes a lock without asking whether the holder lives).
 * - `Unknown`: the lock file is gone, cannot be read or names no process, or `codegraph unlock` failed; the lock stays.
 */
export type StaleLock = Data.TaggedEnum<{
  readonly Cleared: {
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
export const StaleLock = Data.taggedEnum<StaleLock>();
