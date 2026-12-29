import { Worker } from 'node:worker_threads';

import { NodeWorker } from '@effect/platform-node';

/**
 * Starts the program of the voice in a thread of Node's each time
 * it is asked. The thread gets none of the Launcher's variables.
 */
export const voiceThreadLayer = (program: string) => {
  return NodeWorker.layer(() => {
    return new Worker(program, {
      env: {},
      // The model says on the standard output that it loads, which nobody reads.
      stdout: true,
    });
  });
};
