import { Option } from 'effect';

import type { ReportsState } from '#src/features/reports/model/reports-state.ts';
import type { ScreenAction, ScreenKey } from '#src/pages/launcher-page/screen-parts.ts';

/**
 * Whether reports are sent, in a build that can send any.
 */
export type ReportsAnswer = Exclude<ReportsState, 'unavailable'>;

/**
 * What the page says of the reports: the question or what holds, the answers there are, and what follows from them.
 */
interface ReportsWords {
  /**
   * The answers, all of one rank, so that none is nearer than the other.
   */
  readonly answers: readonly ScreenAction[];
  /**
   * Whether the page asks, or says what holds.
   */
  readonly key: Extract<ScreenKey, 'question' | 'reports'>;
  /**
   * What the quiet line in the header says: whether anything is sent now.
   */
  readonly line: string;
  /**
   * What follows from an answer, in its two lines.
   */
  readonly note: readonly [string, string];
  /**
   * The title in its two lines.
   */
  readonly title: readonly [string, string];
}

/**
 * What the page says of the reports, by whether they are sent.
 */
type WordsByAnswer = { readonly [Answer in ReportsAnswer]: ReportsWords };

/**
 * What is taken out of a report before it is sent, and what is never in one, in its two lines.
 */
export const REPORTS_LEAVE_OUT: readonly [string, string] = ['We remove your name and address.', 'Your files and screen are never sent.'];

/**
 * What the page says of an answer that could not be kept, in its two lines.
 */
export const CHOICE_NOT_KEPT: readonly [string, string] = ['Your choice could not be saved. Try once more,', 'or look whether this computer has room left.'];

/**
 * The answer that turns reports off.
 */
const TURN_OFF: ScreenAction = {
  command: 'decline',
  label: 'Turn them off',
  rank: 'other',
};

/**
 * What the page says while reports are off, whether that is kept or not.
 */
const OFF: Omit<ReportsWords, 'answers'> = {
  key: 'reports',
  line: 'Reports are off',
  note: ['The Launcher sends nothing.', 'A Stage still open from before reports until you close it.'],
  title: ['Reports', 'are off'],
};

/**
 * The words of each answer, the missing one included.
 */
export const REPORTS_WORDS: WordsByAnswer = {
  agreed: {
    answers: [TURN_OFF],
    key: 'reports',
    line: 'Reports are on',
    note: ['Turned off, the Launcher stops at once.', 'An open Stage reports until you close it.'],
    title: ['Reports', 'are on'],
  },
  declined: {
    ...OFF,
    answers: [
      {
        command: 'agree',
        label: 'Turn them on',
        rank: 'other',
      },
    ],
  },
  declinedUnkept: {
    ...OFF,
    answers: [TURN_OFF],
  },
  unasked: {
    answers: [
      {
        command: 'agree',
        label: 'Yes, send reports',
        rank: 'other',
      },
      {
        command: 'decline',
        label: 'No, send nothing',
        rank: 'other',
      },
    ],
    key: 'question',
    line: 'Reports are off',
    note: ['Nothing is sent before a yes.', 'Change your answer at any time, at the top right.'],
    title: ['Tell us what', 'goes wrong?'],
  },
};

/**
 * What stays to be said of how the reports stand, whenever the page about them is opened: a no that is not kept is
 * forgotten once the Launcher quits, until it is given again.
 */
export const standingRefusal = (reports: ReportsState): Option.Option<readonly string[]> => {
  if (reports !== 'declinedUnkept') {
    return Option.none();
  }

  return Option.some(CHOICE_NOT_KEPT);
};
