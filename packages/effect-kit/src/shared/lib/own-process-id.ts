import { Effect } from 'effect';

/**
 * The part of Node's `process` global this module reads. The package's sources are type-checked without Node's types,
 * since all but the modules that run a process also run in a browser or a Worker.
 */
declare const process: {
  readonly pid: number;
};

/**
 * The id of this process: the id a process it starts reads as its parent's. No Effect API gives it, and the `process`
 * global is restricted everywhere else, so this module declares the one member it needs for itself and is the one place
 * that reads it.
 */
export const ownProcessId = Effect.sync(() => {
  return process.pid;
});
