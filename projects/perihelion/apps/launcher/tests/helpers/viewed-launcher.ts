import { AppUpdateState, DiskFull, InstallState, SourceUnknown, UpdateState, VersionNumber } from '@microeinhundert/updates';
import { Option } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import type { LauncherNotice } from '#src/pages/launcher-page/launcher-notice.ts';
import type { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { launcherView } from '#src/pages/launcher-page/launcher-view.ts';
import { UNTOUCHED_SHOW } from '#src/pages/launcher-page/show-screens.ts';

/**
 * What the page itself knows beside the Launcher.
 */
export type PageState = Parameters<typeof launcherView>[1];

/**
 * A page on which nothing was pressed.
 */
export const UNTOUCHED: PageState = {
  isStopAsked: false,
  reports: {
    answering: Option.none(),
    isUnsaved: false,
    openedOn: Option.none(),
  },
  show: UNTOUCHED_SHOW,
};

/**
 * A Launcher whose Stage waits to be started, and whose reports nobody was asked about.
 */
export const READY: LauncherSnapshot = {
  hasMoved: false,
  install: InstallState.cases.Installed.make({
    version: VersionNumber.make('1.4.0'),
  }),
  isOpeningPlayed: true,
  launcher: {
    version: VersionNumber.make('0.1.0'),
  },
  launcherUpdate: AppUpdateState.cases.Idle.make({}),
  reports: 'unasked',
  run: StageRun.cases.Stopped.make({}),
  update: UpdateState.cases.Idle.make({}),
  voice: 'ready',
};

/**
 * The Launcher in another installation.
 */
export const installing = (install: InstallState): LauncherSnapshot => {
  return {
    ...READY,
    install,
  };
};

/**
 * The Launcher whose Stage does something else.
 */
export const running = (run: StageRun): LauncherSnapshot => {
  return {
    ...READY,
    run,
  };
};

/**
 * The Launcher whose Show plays, or waits for the answer to its warning.
 */
export const showing = (isFlashWarningGiven: boolean): LauncherSnapshot => {
  return running(
    StageRun.cases.Running.make({
      isFlashWarningGiven,
      isPlaying: isFlashWarningGiven,
      seconds: 31,
    }),
  );
};

/**
 * The Launcher in the middle of its download.
 */
export const DOWNLOADING = installing(
  InstallState.cases.Downloading.make({
    received: 34,
    size: 100,
  }),
);

/**
 * The Launcher that unpacks its Stage.
 */
export const UNPACKING = installing(InstallState.cases.Unpacking.make({}));

/**
 * The Launcher whose Stage has closed.
 */
export const LOST = running(StageRun.cases.Lost.make({}));

/**
 * The Launcher whose installation ended for want of room.
 */
export const failedOnDisk = (): LauncherSnapshot => {
  return installing(
    InstallState.cases.Failed.make({
      failure: DiskFull.make({
        missing: 1,
      }),
    }),
  );
};

/**
 * The Launcher whose build names no place to download from.
 */
export const failedWithoutSource = (): LauncherSnapshot => {
  return installing(
    InstallState.cases.Failed.make({
      failure: SourceUnknown.make({}),
    }),
  );
};

/**
 * What the header says of what is installed and of what is newer.
 */
export const noticeOf = (snapshot: LauncherSnapshot, state = UNTOUCHED): LauncherNotice => {
  return launcherView(snapshot, state).header.notice;
};

/**
 * What the header says while an update of the Stage is that far.
 */
export const noticeWhile = (update: UpdateState, snapshot = READY, state = UNTOUCHED): LauncherNotice => {
  return noticeOf(
    {
      ...snapshot,
      update,
    },
    state,
  );
};

/**
 * What the header says while an update of the Launcher itself is that far.
 */
export const noticeOfLauncher = (launcherUpdate: AppUpdateState, snapshot = READY): LauncherNotice => {
  return noticeOf({
    ...snapshot,
    launcherUpdate,
  });
};

/**
 * Which screen the page shows, and whether it is a poster or a page.
 */
export const shown = (snapshot: LauncherSnapshot, state = UNTOUCHED): readonly string[] => {
  const { screen } = launcherView(snapshot, state);

  return [screen.kind, screen.key];
};
