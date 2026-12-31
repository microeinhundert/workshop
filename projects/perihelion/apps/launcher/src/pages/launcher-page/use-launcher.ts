import { Array, Function, Option } from 'effect';
import { useMemo } from 'react';

import type { Transport } from '#src/features/playback/model/stage-control.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { placeOf } from '#src/features/playback/model/stage-telling.ts';
import { doCommand, transportForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { launcherScreen } from '#src/pages/launcher-page/launcher-screen.ts';
import type { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { isLauncherMoving, noticePlaceOf } from '#src/pages/launcher-page/launcher-update-notice.ts';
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
 * The commands that wait while another one to the Stage, the installation or the Launcher is under way.
 */
const STAGE_COMMANDS: readonly ScreenCommand[] = ['begin', 'flash', 'move', 'restart', 'retry', 'rewind', 'skip', 'soften', 'start', 'stop'];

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
 * What works a screen: its commands to the Stage and those of the notice over it, the answers
 * about reports, what the page asks before a Show, and the Show. A Launcher that moves takes
 * no more commands, also once the one that moved it was answered, since it is about to quit.
 */
interface LauncherControls {
  readonly commands: CommandSender;
  readonly inNotice: CommandSender;
  readonly isMoving: boolean;
  /**
   * Whether the last command to the Stage asks it to close, and was not refused.
   */
  readonly isStopAsked: boolean;
  readonly opening: OpeningControl;
  readonly reports: ReportsControl;
  readonly show: ShowPosition;
}

/**
 * What the window shows now. The Stage says where its Show is
 * only from time to time, and the page counts on from there.
 */
const useView = (latest: LauncherSnapshot, { isStopAsked, opening: { fields, isChecked, isOpeningPlayed }, reports, show: { seconds } }: LauncherControls): LauncherView => {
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
const useShow = ({ run }: LauncherSnapshot, { refusal, send }: CommandSender, isStopAsked: boolean) => {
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
    // A move would wait until the Stage has closed, and then find none.
    isThere: StageRun.guards.Running(run) && !isStopAsked,
    move: (next, isThere) => {
      return send(transportForm(next), isThere);
    },
  });
};

/**
 * Everything that works the page. The commands are the page's own and not a screen's,
 * since closing the Stage takes its screen away before the answer is there.
 */
const useControls = (latest: LauncherSnapshot): LauncherControls => {
  const screen = launcherScreen(latest, {
    isStopAsked: false,
    show: UNTOUCHED_SHOW,
  });

  // The Opening and its Show are one screen, on which the title says what plays and what rests.
  const place = `${screen.key}: ${titleOf(screen)}`;
  const noticePlace = noticePlaceOf(latest.launcherUpdate);
  const { from, isStopAsked } = useCommand([place, noticePlace]);
  const commands = from(place);
  const choice = useCommand([place]).from(place);

  return {
    commands,
    inNotice: from(noticePlace),
    isMoving: isLauncherMoving(latest.launcherUpdate),
    isStopAsked,
    opening: useOpeningQuestion(latest.isOpeningPlayed, {
      choice,
      commands,
      isAsked: screen.key === 'beginning',
    }),
    reports: useReportsPlace(latest.reports),
    show: useShow(latest, commands, isStopAsked),
  };
};

/**
 * What to say of the last command of the screen that was refused. The page about reports has two that can be, an answer
 * and the start of the Stage in its header, and what the person did last comes first. So has the page before a Show,
 * whose start is more to the point than a choice that was not kept.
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
 * What a button does whose commands go this way.
 */
const pressing = ({ opening, reports, show }: LauncherControls, { send }: CommandSender) => {
  return doCommand({
    answer: reports.answer,
    begin: () => {
      reports.giveWay();
      opening.begin();
    },
    close: reports.close,
    send: (form) => {
      reports.giveWay();
      void send(form);
    },
    turn: show.turn,
  });
};

/**
 * The commands whose buttons take no press just now.
 */
const busyOf = ({ commands, isMoving, opening, reports }: LauncherControls): readonly ScreenCommand[] => {
  return Array.flatten([commands.isBusy || isMoving ? STAGE_COMMANDS : [], opening.isStarting ? STARTS : [], reports.isBusy ? ANSWERS : []]);
};

/**
 * Does a command unless its button takes no press just now. Enter in a field asks
 * for what a button does, and no button holds it back, so both come through here.
 */
const unlessBusy = (busyCommands: readonly ScreenCommand[], onCommand: ScreenHands['onCommand']): ScreenHands['onCommand'] => {
  return (command) => {
    if (!Array.contains(busyCommands, command)) {
      onCommand(command);
    }
  };
};

/**
 * What the buttons, the fields and the timeline of a screen do, and the button of the notice over it.
 */
const handsOf = (controls: LauncherControls, isAboutReports: boolean): ScreenHands => {
  const { commands, inNotice, opening, show } = controls;
  const busyCommands = busyOf(controls);

  return {
    busyCommands,
    fieldRefs: opening.fieldRefs,
    notice: {
      busyCommands,
      onCommand: unlessBusy(busyCommands, pressing(controls, inNotice)),
      refusal: inNotice.refusal,
    },
    onCancel: show.follow,
    onCommand: unlessBusy(busyCommands, pressing(controls, commands)),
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
