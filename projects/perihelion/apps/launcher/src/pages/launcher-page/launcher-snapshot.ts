import { AppUpdateState, InstallState, UpdateState, VersionNumber } from '@microeinhundert/updates';
import { Effect, Schema, Stream } from 'effect';

import { StageInstall } from '#src/features/install/model/stage-install.ts';
import { LauncherUpdate } from '#src/features/launcher-update/model/launcher-update.ts';
import { ThisLauncher } from '#src/features/launcher-update/model/this-launcher.ts';
import { StageControl } from '#src/features/playback/model/stage-control.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { ReportsState } from '#src/features/reports/model/reports-state.ts';
import { Reports } from '#src/features/reports/model/reports.ts';

/**
 * Everything the page shows, at one moment.
 */
export const LauncherSnapshot = Schema.Struct({
  /**
   * Whether the Launcher has moved to where it lies, and was opened by that.
   */
  hasMoved: Schema.Boolean,
  install: InstallState,
  /**
   * The Launcher that runs.
   */
  launcher: Schema.Struct({
    version: VersionNumber,
  }),
  /**
   * How far a newer Launcher is.
   */
  launcherUpdate: AppUpdateState,
  reports: ReportsState,
  run: StageRun,
  /**
   * How far a newer Stage is.
   */
  update: UpdateState,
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
  const reports = yield* Reports;
  const launcherUpdate = yield* LauncherUpdate;
  const { version } = yield* ThisLauncher;

  return Stream.zipLatestAll(stageInstall.changes, reports.changes, stageControl.changes, stageInstall.updates, launcherUpdate.changes).pipe(
    Stream.map(([install, areReported, run, update, ownUpdate]): LauncherSnapshot => {
      return {
        hasMoved: launcherUpdate.hasMoved,
        install,
        launcher: {
          version,
        },
        launcherUpdate: ownUpdate,
        reports: areReported,
        run,
        update,
      };
    }),
  );
}).pipe(Stream.unwrap);

/**
 * Writes what the page shows as data for the page's first render.
 */
const encodeSnapshot = Schema.encodeEffect(LauncherSnapshot);

/**
 * What the page shows now, as data for its first render. The services say
 * what they know at once, so a page without it is a defect of theirs.
 */
export const currentSnapshot = Effect.gen(function* () {
  const head = yield* Stream.runHead(launcherSnapshots);
  const snapshot = yield* Effect.fromOption(head);

  return yield* encodeSnapshot(snapshot);
}).pipe(Effect.orDie);
