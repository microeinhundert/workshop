import { Effect, Schema, Stream } from 'effect';

import { Announcements } from '#src/features/announcement/model/announcements.ts';
import { VoiceState } from '#src/features/announcement/model/voice-state.ts';
import { InstallState } from '#src/features/install/model/install-state.ts';
import { StageInstall } from '#src/features/install/model/stage-install.ts';
import { OpeningSetting } from '#src/features/opening/model/opening-setting.ts';
import { StageControl } from '#src/features/playback/model/stage-control.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { ReportsState } from '#src/features/reports/model/reports-state.ts';
import { Reports } from '#src/features/reports/model/reports.ts';

/**
 * Everything the page shows, at one moment.
 */
export const LauncherSnapshot = Schema.Struct({
  install: InstallState,
  /**
   * Whether the Opening plays before a Show that is started.
   */
  isOpeningPlayed: Schema.Boolean,
  reports: ReportsState,
  run: StageRun,
  voice: VoiceState,
});

/**
 * Everything the page shows, at one moment.
 */
export type LauncherSnapshot = typeof LauncherSnapshot.Type;

/**
 * What the page shows, now and from now on.
 */
export const launcherSnapshots = Effect.gen(function* () {
  const announcements = yield* Announcements;
  const openingSetting = yield* OpeningSetting;
  const stageInstall = yield* StageInstall;
  const stageControl = yield* StageControl;
  const reports = yield* Reports;

  return Stream.zipLatestAll(stageInstall.changes, openingSetting.changes, reports.changes, stageControl.changes, announcements.voice).pipe(
    Stream.map(([install, isOpeningPlayed, areReported, run, voice]): LauncherSnapshot => {
      return {
        install,
        isOpeningPlayed,
        reports: areReported,
        run,
        voice,
      };
    }),
  );
}).pipe(Stream.unwrap);

/**
 * Writes what the page shows as data for the page's first render.
 */
const encodeSnapshot = Schema.encodeEffect(LauncherSnapshot);

/**
 * What the page shows now, as data for its first render. The services say what they know at once, so a page without
 * it is a defect of theirs.
 */
export const currentSnapshot = Effect.gen(function* () {
  const head = yield* Stream.runHead(launcherSnapshots);
  const snapshot = yield* Effect.fromOption(head);

  return yield* encodeSnapshot(snapshot);
}).pipe(Effect.orDie);
