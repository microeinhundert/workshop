import { Console, Effect } from 'effect';

import { recordStage } from '#src/features/sync/api/stage-recorder.ts';

/**
 * Records the stage that runs on this Mac into a file to measure, and says so once it is whole.
 */
export const recordSync = Effect.fn('recordSync')(function* (file: string) {
  yield* recordStage(file);
  yield* Console.log(`recorded ${file}`);
});
