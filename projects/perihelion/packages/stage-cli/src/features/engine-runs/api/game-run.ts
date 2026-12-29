import { Effect } from 'effect';

import { readRunLog } from '#src/features/engine-runs/api/engine-log.ts';
import type { RunEnd } from '#src/features/engine-runs/api/engine-process.ts';
import { cleanResult } from '#src/features/engine-runs/api/engine-result.ts';
import { requireOwnMaterials } from '#src/features/engine-runs/model/material-fallbacks.ts';

/**
 * The proof of an unattended run of the game, which gives the text of its log: fails as {@link cleanResult} does with
 * `EngineRunUnclean` where the engine does not call the run ok or it logged an error, such as the stage's for a
 * material that did not compile, and also where its result file records or its log warns that the engine drew its grey
 * default material in place of one that did not compile or that misses a usage flag.
 */
export const cleanGame = Effect.fn('cleanGame')(function* (end: RunEnd) {
  const result = yield* cleanResult(end);
  const logged = yield* readRunLog(end.files.log);

  yield* Effect.fromResult(requireOwnMaterials(end.title, logged, result));

  return logged;
});
