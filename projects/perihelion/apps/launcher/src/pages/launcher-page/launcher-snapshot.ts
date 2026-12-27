import { Effect, Schema, Stream } from 'effect';

import { InstallState } from '#src/features/install/model/install-state.ts';
import { StageInstall } from '#src/features/install/model/stage-install.ts';
import { StageControl } from '#src/features/playback/model/stage-control.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';

/**
 * Everything the page shows, at one moment.
 */
export const LauncherSnapshot = Schema.Struct({
  install: InstallState,
  run: StageRun,
});

/**
 * Everything the page shows, at one moment.
 */
export type LauncherSnapshot = typeof LauncherSnapshot.Type;

/**
 * What the page shows, now and from now on.
 */
export const launcherSnapshots = Effect.gen(function* () {
  const stageInstall = yield* StageInstall;
  const stageControl = yield* StageControl;

  return Stream.zipLatestWith(stageInstall.changes, stageControl.changes, (install, run): LauncherSnapshot => {
    return {
      install,
      run,
    };
  });
}).pipe(Stream.unwrap);

/**
 * Writes what the page shows as data for the page's first render.
 */
const encodeSnapshot = Schema.encodeEffect(LauncherSnapshot);

/**
 * What the page shows now, as data for its first render. Both services say what they know at once, so a page without
 * it is a defect of theirs.
 */
export const currentSnapshot = Effect.gen(function* () {
  const head = yield* Stream.runHead(launcherSnapshots);
  const snapshot = yield* Effect.fromOption(head);

  return yield* encodeSnapshot(snapshot);
}).pipe(Effect.orDie);
