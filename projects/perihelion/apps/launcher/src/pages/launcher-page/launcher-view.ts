import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Function, Option, Struct } from 'effect';

import type { ReportsState } from '#src/features/reports/model/reports-state.ts';
import { type LauncherNotice, launcherNotice } from '#src/pages/launcher-page/launcher-notice.ts';
import { launcherScreen, type PageOfStage } from '#src/pages/launcher-page/launcher-screen.ts';
import type { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { REPORTS_LEAVE_OUT, REPORTS_WORDS, type ReportsAnswer } from '#src/pages/launcher-page/reports-words.ts';
import { figureOf, type ScreenFigure } from '#src/pages/launcher-page/screen-figure.ts';
import { type LauncherScreen, type PageScreen, type ScreenAction, type StageKey, type StageScreen, titleOf } from '#src/pages/launcher-page/screen-parts.ts';
import { REPORTS_GO_TO, REPORTS_HOLD } from '#src/pages/launcher-page/sentry-words.ts';

/**
 * Where and when the person opened the page about reports: over which screen, and how the reports stood then.
 */
export interface OpenedReports {
  readonly reports: ReportsState;
  readonly stageKey: StageKey;
}

/**
 * What the page itself knows of the reports beside the Launcher.
 */
export interface ReportsPlace {
  /**
   * How the reports stood as the answer that is still under way was given, none where there is none. A no holds before
   * it is written down, and the page stays as it was until it is known what became of that.
   */
  readonly answering: Option.Option<ReportsAnswer>;
  /**
   * Whether the last answer could not be saved, and the person has not left the page that says so.
   */
  readonly isUnsaved: boolean;
  readonly openedOn: Option.Option<OpenedReports>;
}

/**
 * What the page itself knows beside the Launcher.
 */
interface PageState extends PageOfStage {
  readonly reports: ReportsPlace;
}

/**
 * What the header says of the Stage while a page about something else is shown.
 */
interface ScreenStatus {
  readonly figure: Option.Option<ScreenFigure>;
  readonly text: string;
}

/**
 * What stands in the header because of the screen below it: the way to the page about reports, what starts the Stage,
 * and what the Stage does.
 */
interface ScreenHeader {
  readonly link: Option.Option<string>;
  readonly start: Option.Option<ScreenAction>;
  readonly status: Option.Option<ScreenStatus>;
}

/**
 * What stands in the header: what the screen below it asks for, and on every screen what is installed and how far a
 * newer Stage is.
 */
export interface LauncherHeader extends ScreenHeader {
  readonly notice: LauncherNotice;
}

/**
 * Everything the window shows: its header, its screen, and the screen of the Stage, which is the same one unless a page
 * about reports stands in its place.
 */
export interface LauncherView {
  readonly header: LauncherHeader;
  readonly screen: LauncherScreen;
  readonly stageKey: StageKey;
}

/**
 * A screen with what it asks of the header.
 */
interface ScreenView extends Omit<LauncherView, 'header'> {
  readonly header: ScreenHeader;
}

/**
 * Whether a screen of the Stage leaves its place to the question of reports, which holds nothing up: once the download
 * has begun, and whenever no Stage is open. A warning, a failure and a Stage in use come first.
 */
const LEAVES_ROOM_TO_ASK = LookupTable.make<StageKey, boolean>({
  'archive-damaged': false,
  beginning: false,
  checking: false,
  closing: false,
  'disk-full': false,
  downloading: true,
  'flash-warning': false,
  'library-unusable': false,
  lost: true,
  'port-taken': false,
  ready: true,
  running: false,
  'source-unknown': false,
  'source-unreachable': false,
  starting: false,
  unpacking: true,
  'version-list-untrusted': false,
  'version-mismatch': false,
  'version-missing': false,
});

/**
 * The header of a screen of the Stage in a build that can report to nobody.
 */
const EMPTY_HEADER: ScreenHeader = {
  link: Option.none(),
  start: Option.none(),
  status: Option.none(),
};

/**
 * What closes the page about reports, beside answers and beside the question.
 */
const CLOSE_REPORTS: ScreenAction = {
  command: 'close',
  label: 'Close',
  rank: 'other',
};

/**
 * How far what the Stage does is, where that is known. A page waits for the person, so nothing goes on there.
 */
const stageFigure = (stage: StageScreen): Option.Option<ScreenFigure> => {
  if (stage.kind !== 'poster') {
    return Option.none();
  }

  return figureOf(stage.progress);
};

/**
 * The header over a page about reports, which says what the Stage does meanwhile and starts it where it can be.
 */
const headerOver = (stage: StageScreen): ScreenHeader => {
  return {
    link: Option.none(),
    start: Array.findFirst(stage.actions, ({ command, rank }) => {
      return command === 'start' && rank === 'main';
    }),
    status: Option.some({
      figure: stageFigure(stage),
      text: titleOf(stage),
    }),
  };
};

/**
 * Whether a page about reports that was opened over one screen of the Stage may stay over another: a warning that comes
 * meanwhile takes its place.
 */
const isStaying = (openedOver: StageKey, key: StageKey): boolean => {
  return key !== 'flash-warning' || openedOver === 'flash-warning';
};

/**
 * Whether an answer holds the page about reports open: while it is under way, or since it could not be saved.
 */
const isHeld = ({ answering, isUnsaved }: ReportsPlace): boolean => {
  return isUnsaved || Option.isSome(answering);
};

/**
 * Whether the page about reports that the person opened is still open: until another answer holds.
 */
const isOpened = (place: ReportsPlace, reports: ReportsAnswer, key: StageKey): boolean => {
  return Option.exists(place.openedOn, (opened) => {
    if (!isStaying(opened.stageKey, key)) {
      return false;
    }

    return isHeld(place) || opened.reports === reports;
  });
};

/**
 * What the buttons of a page about reports are: the answers, and what closes it where it does not stand open by itself.
 */
const reportsActions = (reports: ReportsAnswer, isAsked: boolean): readonly ScreenAction[] => {
  const { answers } = REPORTS_WORDS[reports];

  if (reports !== 'unasked') {
    return Array.append(answers, CLOSE_REPORTS);
  }

  if (isAsked) {
    return answers;
  }

  return Array.append(answers, {
    ...CLOSE_REPORTS,
    rank: 'quiet',
  });
};

/**
 * The page about reports over a screen of the Stage, whose light it keeps: the question until it is answered, and what
 * holds from then on.
 */
const reportsPage = (reports: ReportsAnswer, { light }: StageScreen, isAsked: boolean): PageScreen => {
  const { key, note, title } = REPORTS_WORDS[reports];

  return {
    actions: reportsActions(reports, isAsked),
    caption: Option.some(REPORTS_GO_TO),
    facts: REPORTS_HOLD,
    key,
    kind: 'page',
    lead: REPORTS_LEAVE_OUT,
    light,
    note: Option.some(note),
    question: Option.none(),
    title,
    tone: 'plain',
  };
};

/**
 * Whether the page about reports opens by itself: where there is no answer yet, or the last one holds it open.
 */
const isAsking = (place: ReportsPlace, reports: ReportsAnswer, key: StageKey): boolean => {
  if (!LEAVES_ROOM_TO_ASK.get(key)) {
    return false;
  }

  return isHeld(place) || reports === 'unasked';
};

/**
 * What the window shows in a build that can report.
 */
const askingView = (reports: ReportsAnswer, stage: StageScreen, place: ReportsPlace): ScreenView => {
  const { key } = stage;
  const isAsked = isAsking(place, reports, key);

  if (isAsked || isOpened(place, reports, key)) {
    return {
      header: headerOver(stage),
      screen: reportsPage(reports, stage, isAsked),
      stageKey: key,
    };
  }

  return {
    header: Struct.assign(EMPTY_HEADER, {
      link: Option.some(REPORTS_WORDS[reports].line),
    }),
    screen: stage,
    stageKey: key,
  };
};

/**
 * The one place that decides which screen it is, and with that whether it is a poster or a page: what the person
 * opened, then a warning, a failure or a Stage in use, then the question of reports, then what the Stage does.
 */
const screenView = (snapshot: LauncherSnapshot, state: PageState): ScreenView => {
  const { reports } = snapshot;
  const stage = launcherScreen(snapshot, state);

  if (reports !== 'unavailable') {
    return askingView(Option.getOrElse(state.reports.answering, Function.constant(reports)), stage, state.reports);
  }

  return {
    header: EMPTY_HEADER,
    screen: stage,
    stageKey: stage.key,
  };
};

/**
 * What the window shows for what the Launcher and the page know: one screen, and over each the same notice of what
 * is installed.
 */
export const launcherView = (snapshot: LauncherSnapshot, state: PageState): LauncherView => {
  const { header, screen, stageKey } = screenView(snapshot, state);

  return {
    header: {
      ...header,
      notice: launcherNotice(snapshot),
    },
    screen,
    stageKey,
  };
};
