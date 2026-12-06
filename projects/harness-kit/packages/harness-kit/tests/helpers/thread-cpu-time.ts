import { Duration, Effect } from 'effect';

/**
 * The CPU time the current thread has used so far, user and system together. A test that times a piece of its own code
 * by it is timed by the work the code did, which, unlike the time the code took, does not grow while other processes
 * wait for the machine (#1356). Only Node's `process` reports it, which Effect offers no access to.
 */
export const threadCpuTime = Effect.sync(() => {
  const { system, user } = globalThis.process.threadCpuUsage();

  return Duration.micros(BigInt(user + system));
});
