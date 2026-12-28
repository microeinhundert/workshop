import { Array, Function, Option } from 'effect';
import { useMemo } from 'react';

import type { Transport } from '#src/features/playback/model/stage-control.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { placeOf } from '#src/features/playback/model/stage-telling.ts';
import { doCommand, transportForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { launcherScreen } from '#src/pages/launcher-page/launcher-screen.ts';
import type { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { type LauncherView, launcherView } from '#src/pages/launcher-page/launcher-view.ts';
import type { ScreenHands } from '#src/pages/launcher-page/screen-hands.ts';
import { type ScreenCommand, titleOf } from '#src/pages/launcher-page/screen-parts.ts';
import { UNTOUCHED_SHOW } from '#src/pages/launcher-page/show-screens.ts';
import { type CommandSender, useCommand } from '#src/pages/launcher-page/use-command.ts';
import { type OpeningControl, useOpeningQuestion } from '#src/pages/launcher-page/use-opening-question.ts';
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
 * The commands that wait while another one to the Stage or the installation is under way.
 */
const STAGE_COMMANDS: readonly ScreenCommand[] = ['begin', 'flash', 'retry', 'rewind', 'skip', 'soften', 'start', 'stop'];

/**
 * The commands that wait while a Show has been started and the Stage has not told of it yet.
 */
const STARTS: readonly ScreenCommand[] = ['begin'];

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
 * What works a screen: the page's commands to the Stage, its answers about reports, what it asks before a Show, and the
 * Show.
 */
interface LauncherControls {
  readonly commands: CommandSender;
  readonly opening: OpeningControl;
  readonly reports: ReportsControl;
  readonly show: ShowPosition;
}

/**
 * What the window shows now. The Stage says where its Show is only from time to time, and the page counts on from
 * there.
 */
const useView = (latest: LauncherSnapshot, { commands: { isStopAsked }, opening: { fields, isChecked, isOpeningPlayed }, reports, show: { seconds } }: LauncherControls): LauncherView => {
  const { answering, isUnsaved, openedOn } = reports.place;

  return useMemo(() => {
    return launcherView(
      {
        ...latest,
        isOpeningPlayed,
      },
      {
        isStopAsked,
        reports: {
          answering,
          isUnsaved,
          openedOn,
        },
        show: {
          fields,
          isChecked,
          place: Option.some(seconds),
        },
      },
    );
  }, [answering, fields, isChecked, isOpeningPlayed, isStopAsked, isUnsaved, latest, openedOn, seconds]);
};

/**
 * The Show on the Stage with the Opening before it, and what moves it.
 */
const useShow = ({ run }: LauncherSnapshot, { isStopAsked, refusal, send }: CommandSender) => {
  const transport = useMemo((): Transport => {
    if (!StageRun.guards.Running(run)) {
      return STILL;
    }

    return {
      isPlaying: run.isPlaying,
      seconds: placeOf(run),
    };
  }, [run]);

  return useShowPosition(transport, {
    isRefused: Option.isSome(refusal),
    // A move would take the place of the command that closes the Stage.
    isThere: StageRun.guards.Running(run) && !isStopAsked,
    move: (next) => {
      return send(transportForm(next));
    },
  });
};

/**
 * Everything that works the page. The commands are the page's own and not a screen's, since closing the Stage takes its
 * screen away before the answer is there.
 */
const useControls = (latest: LauncherSnapshot): LauncherControls => {
  const screen = launcherScreen(latest, {
    isStopAsked: false,
    show: UNTOUCHED_SHOW,
  });

  // The Opening and its Show are one screen, on which the title says what plays and what rests.
  const place = `${screen.key}: ${titleOf(screen)}`;
  const commands = useCommand(place);
  const choice = useCommand(place);

  return {
    commands,
    opening: useOpeningQuestion(latest.isOpeningPlayed, {
      choice,
      commands,
      isAsked: screen.key === 'beginning',
    }),
    reports: useReportsPlace(latest.reports),
    show: useShow(latest, commands),
  };
};

/**
 * What to say of the last command that was refused. The page about reports has two that can be, an answer and the start
 * of the Stage in its header, and what the person did last comes first. So has the page before a Show, whose start is
 * more to the point than a choice that was not kept.
 */
const refusalOn = (isAboutReports: boolean, { commands, opening, reports }: LauncherControls): Option.Option<readonly string[]> => {
  if (!isAboutReports) {
    return Option.orElse(commands.refusal, Function.constant(opening.refusal));
  }

  if (!reports.isLatest) {
    return Option.orElse(commands.refusal, Function.constant(reports.refusal));
  }

  return Option.orElse(reports.refusal, Function.constant(commands.refusal));
};

/**
 * What the buttons, the fields and the timeline of a screen do.
 */
const handsOf = (controls: LauncherControls, isAboutReports: boolean): ScreenHands => {
  const { commands, opening, reports, show } = controls;

  return {
    busyCommands: Array.flatten([commands.isBusy ? STAGE_COMMANDS : [], opening.isStarting ? STARTS : [], reports.isBusy ? ANSWERS : []]),
    fieldRefs: opening.fieldRefs,
    onCancel: show.follow,
    onCommand: doCommand({
      answer: reports.answer,
      begin: () => {
        reports.giveWay();
        opening.begin();
      },
      close: reports.close,
      send: (form) => {
        reports.giveWay();
        void commands.send(form);
      },
      turn: show.turn,
    }),
    onField: opening.fill,
    onHold: show.hold,
    onOpening: opening.choose,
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
 * Makes one view of what the Launcher says and what the page itself knows, and gives its screen what works it.
 */
export const useLauncher = (latest: LauncherSnapshot): Launcher => {
  const controls = useControls(latest);
  const { reports } = controls;
  const view = useView(latest, controls);
  const isAboutReports = view.screen.key !== view.stageKey;

  // What was opened is closed for good once something else took its place. React renders again at once.
  if (Option.isSome(reports.place.openedOn) && !isAboutReports) {
    reports.close();
  }

  return {
    hands: handsOf(controls, isAboutReports),
    openReports: openingReports(reports, latest, view),
    view,
  };
};
