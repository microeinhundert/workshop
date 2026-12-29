import { Array, Function, Option } from 'effect';
import { useMemo } from 'react';

import type { Transport } from '#src/features/playback/model/stage-control.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { doCommand, transportForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { launcherScreen } from '#src/pages/launcher-page/launcher-screen.ts';
import type { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { isLauncherMoving, noticePlaceOf } from '#src/pages/launcher-page/launcher-update-notice.ts';
import { type LauncherView, launcherView, type ReportsPlace } from '#src/pages/launcher-page/launcher-view.ts';
import type { ScreenHands } from '#src/pages/launcher-page/screen-hands.ts';
import type { ScreenCommand } from '#src/pages/launcher-page/screen-parts.ts';
import { type CommandSender, useCommand } from '#src/pages/launcher-page/use-command.ts';
import { type ReportsControl, useReportsPlace } from '#src/pages/launcher-page/use-reports-place.ts';
import { type ShowPosition, useShowPosition } from '#src/pages/launcher-page/use-show-position.ts';

/**
 * The Launcher as the page shows it, and what works it.
 */
interface Launcher {
  readonly hands: ScreenHands;
  /**
   * Opens the page about reports.
   */
  readonly openReports: () => void;
  readonly view: LauncherView;
}

/**
 * What the page itself knows, which the view is made from beside the snapshot.
 */
interface ViewState {
  readonly isStopAsked: boolean;
  readonly place: ReportsPlace;
  /**
   * Where the Show is by now, in seconds.
   */
  readonly seconds: number;
}

/**
 * The commands that wait while another one to the Stage, the installation or the Launcher is under way.
 */
const STAGE_COMMANDS: readonly ScreenCommand[] = ['flash', 'move', 'restart', 'retry', 'soften', 'start', 'stop'];

/**
 * The commands that wait while an answer is under way.
 */
const ANSWERS: readonly ScreenCommand[] = ['agree', 'decline'];

/**
 * A Show that is not there: it stands still at its beginning.
 */
const STILL: Transport = {
  isPlaying: false,
  seconds: 0,
};

/**
 * What the window shows now. The Stage says where its Show is
 * only from time to time, and the page counts on from there.
 */
const useView = (latest: LauncherSnapshot, { isStopAsked, place: { answering, isUnsaved, openedOn }, seconds }: ViewState): LauncherView => {
  return useMemo(() => {
    const { run } = latest;

    const now = StageRun.guards.Running(run)
      ? StageRun.cases.Running.make({
          ...run,
          seconds,
        })
      : run;

    return launcherView(
      {
        ...latest,
        run: now,
      },
      {
        isStopAsked,
        reports: {
          answering,
          isUnsaved,
          openedOn,
        },
      },
    );
  }, [answering, isStopAsked, isUnsaved, latest, openedOn, seconds]);
};

/**
 * The Show on the Stage, and what moves it.
 */
const useShow = ({ run }: LauncherSnapshot, { refusal, send }: CommandSender, isStopAsked: boolean) => {
  return useShowPosition(StageRun.guards.Running(run) ? run : STILL, {
    isRefused: Option.isSome(refusal),
    // A move would take the place of the command that closes the Stage.
    isThere: StageRun.guards.Running(run) && !isStopAsked,
    move: (next) => {
      return send(transportForm(next));
    },
  });
};

/**
 * What works a screen: its commands to the Stage and those of the notice over it,
 * the answers about reports, and the Show. A Launcher that moves takes no more
 * commands, also once the one that moved it was answered, since it is about to quit.
 */
interface LauncherControls {
  readonly commands: CommandSender;
  readonly inNotice: CommandSender;
  readonly isMoving: boolean;
  readonly reports: ReportsControl;
  readonly show: ShowPosition;
}

/**
 * What to say of the last command of the screen that was refused. The page about reports has two that can be, an answer
 * and the start of the Stage in its header, and what the person did last comes first.
 */
const refusalOn = (isAboutReports: boolean, { commands, reports }: LauncherControls): Option.Option<readonly string[]> => {
  if (!isAboutReports) {
    return commands.refusal;
  }

  if (!reports.isLatest) {
    return Option.orElse(commands.refusal, Function.constant(reports.refusal));
  }

  return Option.orElse(reports.refusal, Function.constant(commands.refusal));
};

/**
 * What a button does whose commands go this way.
 */
const pressing = ({ reports, show }: LauncherControls, { send }: CommandSender) => {
  return doCommand({
    answer: reports.answer,
    close: reports.close,
    send: (form) => {
      reports.giveWay();
      void send(form);
    },
    turn: show.turn,
  });
};

/**
 * What the buttons and the timeline of a screen do, and the button of the notice over it.
 */
const handsOf = (controls: LauncherControls, isAboutReports: boolean): ScreenHands => {
  const { commands, inNotice, isMoving, reports, show } = controls;
  const busyCommands = Array.appendAll(commands.isBusy || isMoving ? STAGE_COMMANDS : [], reports.isBusy ? ANSWERS : []);

  return {
    busyCommands,
    notice: {
      busyCommands,
      onCommand: pressing(controls, inNotice),
      refusal: inNotice.refusal,
    },
    onCancel: show.follow,
    onCommand: pressing(controls, commands),
    onHold: show.hold,
    onRelease: show.release,
    refusal: refusalOn(isAboutReports, controls),
  };
};

/**
 * Opens the page about reports from the screen that is shown.
 */
const openingReports = ({ open }: ReportsControl, { reports }: LauncherSnapshot, { stageKey }: LauncherView) => {
  return (): void => {
    open({
      reports,
      stageKey,
    });
  };
};

/**
 * The key of the screen about the Stage, whatever the person has asked of it since.
 */
const screenKeyOf = (latest: LauncherSnapshot): string => {
  return launcherScreen(latest, {
    isStopAsked: false,
  }).key;
};

/**
 * Makes one view of what the Launcher says and what the page itself knows, and gives
 * its screen what works it. The commands are the page's own and not a screen's,
 * since closing the Stage takes its screen away before the answer is there.
 */
export const useLauncher = (latest: LauncherSnapshot): Launcher => {
  const { from, isStopAsked } = useCommand();
  const commands = from(screenKeyOf(latest));
  const reports = useReportsPlace(latest.reports);
  const show = useShow(latest, commands, isStopAsked);

  const view = useView(latest, {
    isStopAsked,
    place: reports.place,
    seconds: show.seconds,
  });

  const isAboutReports = view.screen.key !== view.stageKey;

  // What was opened is closed for good once something else took its place. React renders again at once.
  if (Option.isSome(reports.place.openedOn) && !isAboutReports) {
    reports.close();
  }

  return {
    hands: handsOf(
      {
        commands,
        inNotice: from(noticePlaceOf(latest.launcherUpdate)),
        isMoving: isLauncherMoving(latest.launcherUpdate),
        reports,
        show,
      },
      isAboutReports,
    ),
    openReports: openingReports(reports, latest, view),
    view,
  };
};
