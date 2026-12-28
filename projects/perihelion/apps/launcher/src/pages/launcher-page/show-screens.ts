import { LookupTable } from '@microeinhundert/effect-kit';
import { Boolean, Function, Option } from 'effect';

import type { VoiceState } from '#src/features/announcement/model/voice-state.ts';
import type { StageRun } from '#src/features/playback/model/stage-run.ts';
import { placeOf } from '#src/features/playback/model/stage-telling.ts';
import type { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { EMPTY_FIELDS, fieldState, type OpeningFields } from '#src/pages/launcher-page/opening-fields.ts';
import { type PageScreen, type PosterScreen, type ScreenAction, ScreenProgress, type StageKey, type StageScreen } from '#src/pages/launcher-page/screen-parts.ts';
import { openingPart, SHOW_SECONDS } from '#src/pages/launcher-page/show-time.ts';

/**
 * A Stage that runs and answers.
 */
type RunningStage = (typeof StageRun.cases.Running)['Type'];

/**
 * What the Launcher knows of the Opening beside the Stage.
 */
type OpeningSnapshot = Pick<LauncherSnapshot, 'isOpeningPlayed' | 'voice'>;

/**
 * What the page itself knows of the Show.
 */
export interface PageOfShow {
  readonly fields: OpeningFields;
  /**
   * Whether the person has asked for the Show with something wrong in the fields, so that it is said.
   */
  readonly isChecked: boolean;
  /**
   * Where the page has counted the Show on to, or where the person holds it, in seconds from its first beat, before
   * which the Opening is. None where it goes by what the Stage said last.
   */
  readonly place: Option.Option<number>;
}

/**
 * What the page knows of a Show before the person has done anything.
 */
export const UNTOUCHED_SHOW: PageOfShow = {
  fields: EMPTY_FIELDS,
  isChecked: false,
  place: Option.none(),
};

/**
 * The button that closes the Stage.
 */
export const CLOSE_STAGE: ScreenAction = {
  command: 'stop',
  label: 'Close the Stage',
  rank: 'quiet',
};

/**
 * The button that takes the Show back to its beginning, from where it can be begun anew.
 */
const START_OVER: ScreenAction = {
  command: 'rewind',
  label: 'Start over',
  rank: 'quiet',
};

/**
 * The button that ends the Opening.
 */
const SKIP_OPENING: ScreenAction = {
  command: 'skip',
  label: 'Skip',
  rank: 'quiet',
};

/**
 * The button that pauses what plays.
 */
const PAUSE: ScreenAction = {
  command: 'pause',
  label: 'Pause',
  rank: 'main',
};

/**
 * The button that plays what is paused.
 */
const PLAY: ScreenAction = {
  command: 'play',
  label: 'Play',
  rank: 'main',
};

/**
 * The warning of flashing light, which stands before the Show and takes the page for itself.
 */
const FLASH_WARNING_PAGE: PageScreen<StageKey> = {
  actions: [
    {
      command: 'soften',
      label: 'Use softened flashes',
      rank: 'main',
    },
    {
      command: 'flash',
      label: 'Use full flashes',
      rank: 'other',
    },
    CLOSE_STAGE,
  ],
  caption: Option.none(),
  facts: [['Strobes flash across the whole Hall, up to 3 times a second.'], ['Softened, the strobes only glow.', 'That lowers the risk, but doesn’t remove it.']],
  key: 'flash-warning',
  kind: 'page',
  lead: ['Flashing lights can set off seizures in people with photosensitive epilepsy.'],
  light: {
    kind: 'unlit',
  },
  note: Option.none(),
  question: Option.none(),
  title: ['This Show has', 'flashing lights'],
  tone: 'warning',
};

/**
 * What the page before a Show says of the Opening, by whether it plays.
 */
const beginningWords = (isOpeningPlayed: boolean): Pick<PageScreen, 'lead' | 'note'> => {
  if (isOpeningPlayed) {
    return {
      lead: ['The Opening puts the name on the LED wall,', 'and a voice announces it.'],
      note: Option.some(['The Opening takes 26 seconds.', 'You can skip it while it plays.']),
    };
  }

  return {
    lead: ['The Opening is off.', 'The Show starts on its first beat.'],
    note: Option.none(),
  };
};

/**
 * The page before a Show: who is on stage, and whether the Opening announces them.
 */
const beginningPage = (isOpeningPlayed: boolean, { fields, isChecked }: PageOfShow): PageScreen<StageKey> => {
  // What stands in the fields matters to nobody while the Opening is off.
  const isFaultSaid = isChecked && isOpeningPlayed;

  return {
    ...beginningWords(isOpeningPlayed),
    actions: [
      {
        command: 'begin',
        label: 'Start the Show',
        rank: 'main',
      },
      CLOSE_STAGE,
    ],
    caption: Option.none(),
    facts: [],
    key: 'beginning',
    kind: 'page',
    light: {
      kind: 'low',
    },
    question: Option.some({
      artist: fieldState(fields.artist, isFaultSaid),
      isOpeningPlayed,
      sayAs: fieldState(fields.sayAs, isFaultSaid),
    }),
    title: ['Who is', 'on stage?'],
    tone: 'plain',
  };
};

/**
 * What the Opening's poster says beside how long it still plays: where to look, unless there is something to say of its
 * voice.
 */
const VOICE_WORDS = LookupTable.make<VoiceState, string>({
  preparing: 'Its voice is still getting ready.',
  ready: 'Watch it in the Stage’s window.',
  silent: 'It plays without its voice this time.',
});

/**
 * What the poster of an Opening or a Show has of its own beside how far it is.
 */
interface RunningPart extends Pick<PosterScreen, 'actions' | 'title' | 'words'> {
  readonly lightKind: 'fill' | 'fill-low' | 'line' | 'line-low';
}

/**
 * An Opening while it rests. Its title is no sentence, since that would leave its actions no room in a small window.
 */
const OPENING_PAUSED: RunningPart = {
  actions: [PLAY, START_OVER, CLOSE_STAGE],
  lightKind: 'fill-low',
  title: 'Opening paused',
  words: ['Press play to go on from here, or start over with another name.'],
};

/**
 * A Show while it plays.
 */
const SHOW_PLAYING: RunningPart = {
  actions: [PAUSE, CLOSE_STAGE],
  lightKind: 'line',
  title: 'The Show is playing',
  words: ['Watch it in the Stage’s window.', 'When it ends, it starts over.'],
};

/**
 * A Show while it rests.
 */
const SHOW_PAUSED: RunningPart = {
  actions: [PLAY, START_OVER, CLOSE_STAGE],
  lightKind: 'line-low',
  title: 'The Show is paused',
  words: ['Press play to go on from here, or pick another moment on the line.'],
};

/**
 * An Opening while it plays.
 */
const openingPlaying = (voice: VoiceState): RunningPart => {
  return {
    actions: [PAUSE, SKIP_OPENING, CLOSE_STAGE],
    lightKind: 'fill',
    title: 'Opening playing',
    words: ['The Show begins at 0:00.', VOICE_WORDS.get(voice)],
  };
};

/**
 * The poster of an Opening or of the Show after it, whose light stands where they are. It is one screen all along, so
 * nothing comes or goes as the one turns into the other.
 */
const runningPoster = ({ lightKind, ...rest }: RunningPart, part: number, progress: ScreenProgress): PosterScreen<StageKey> => {
  return {
    ...rest,
    key: 'running',
    kind: 'poster',
    light: {
      kind: lightKind,
      part,
    },
    progress,
  };
};

/**
 * The poster of the Opening, which fills the name with light until the Show begins.
 */
const openingPoster = (secondsLeft: number, isPlaying: boolean, voice: VoiceState): PosterScreen<StageKey> => {
  return runningPoster(
    isPlaying ? openingPlaying(voice) : OPENING_PAUSED,
    openingPart(secondsLeft),
    ScreenProgress.cases.Opening.make({
      secondsLeft,
    }),
  );
};

/**
 * The poster of the Show, which lights the name up to its moment.
 */
const showPoster = (seconds: number, isPlaying: boolean): PosterScreen<StageKey> => {
  return runningPoster(
    isPlaying ? SHOW_PLAYING : SHOW_PAUSED,
    seconds / SHOW_SECONDS,
    ScreenProgress.cases.Show.make({
      seconds,
    }),
  );
};

/**
 * Whether the Stage holds the Show at its very beginning, as it does until somebody begins it. A Show that is paused as
 * it plays never stands there.
 */
const isAtBeginning = ({ isPlaying, openingSecondsLeft, seconds }: RunningStage): boolean => {
  return Boolean.every([!isPlaying, Option.isNone(openingSecondsLeft), seconds === 0]);
};

/**
 * The screen of a Stage that runs and answers.
 */
export const runningScreen = (run: RunningStage, { isOpeningPlayed, voice }: OpeningSnapshot, page: PageOfShow): StageScreen => {
  const { isFlashWarningGiven, isPlaying } = run;

  if (!isFlashWarningGiven) {
    return FLASH_WARNING_PAGE;
  }

  if (isAtBeginning(run)) {
    return beginningPage(isOpeningPlayed, page);
  }

  const place = Option.getOrElse(page.place, Function.constant(placeOf(run)));

  if (place < 0) {
    return openingPoster(-place, isPlaying, voice);
  }

  return showPoster(place, isPlaying);
};
