import { Effect } from 'effect';

import { readRunLog } from '#src/shared/api/engine-log.ts';
import { runEngineCleanly } from '#src/shared/api/engine-result.ts';
import type { EngineRun } from '#src/shared/model/engine-run.ts';
import { requireOwnMaterials } from '#src/shared/model/material-fallbacks.ts';

/**
 * Runs an agent-mode run of the game, whose turn it is, gives the text of its log and passes on what it left there and
 * in its result file, since a run that exits with 0 may still have failed: fails as `runEngineCleanly` does with
 * `EngineRunUnclean` where the engine does not call the run ok or it logged an error, such as the stage's for a
 * material that did not compile, and also where its result file records or its log warns that the engine drew its grey
 * default material in place of one that did not compile or that misses a usage flag.
 */
export const runGameCleanly = Effect.fn('runGameCleanly')(function* (run: EngineRun) {
  const { log, result } = yield* runEngineCleanly(run);
  const logged = yield* readRunLog(log);

  yield* Effect.fromResult(requireOwnMaterials(run.title, logged, result));

  return logged;
});
