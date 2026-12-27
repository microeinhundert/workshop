import type { ReportsState } from '#src/features/reports/model/reports-state.ts';

/**
 * Whether reports are sent, in a build that can send any.
 */
export type ReportsAnswer = Exclude<ReportsState, 'unavailable'>;

/**
 * An answer the person can give: whether reports are sent from then on, and what its button says.
 */
interface OfferedAnswer {
  readonly areSent: boolean;
  readonly label: string;
}

/**
 * What the page says of the reports: the question or what holds, the answers there are, and what follows from them.
 */
interface ReportsWords {
  readonly answers: readonly OfferedAnswer[];
  /**
   * What the quiet line at the top of the poster says: whether anything is sent now.
   */
  readonly line: string;
  readonly note: string;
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
 * What is taken out of a report before it is sent, and what is never in one.
 */
export const REPORTS_LEAVE_OUT = 'We remove your name and address. Your files and screen are never sent.';

/**
 * What the page says of an answer that could not be kept.
 */
export const CHOICE_NOT_KEPT = 'Your choice could not be saved. Try once more, or look whether this computer has room left.';

/**
 * The words of each answer, the missing one included.
 */
export const REPORTS_WORDS: WordsByAnswer = {
  agreed: {
    answers: [
      {
        areSent: false,
        label: 'Turn them off',
      },
    ],
    line: 'Reports are on',
    note: 'Turned off, the Launcher stops at once. An open Stage reports until you close it.',
    title: ['Reports', 'are on'],
  },
  declined: {
    answers: [
      {
        areSent: true,
        label: 'Turn them on',
      },
    ],
    line: 'Reports are off',
    note: 'The Launcher sends nothing. A Stage still open from before reports until you close it.',
    title: ['Reports', 'are off'],
  },
  declinedUnkept: {
    answers: [
      {
        areSent: false,
        label: 'Turn them off',
      },
    ],
    line: 'Reports are off',
    note: CHOICE_NOT_KEPT,
    title: ['Reports', 'are off'],
  },
  unasked: {
    answers: [
      {
        areSent: true,
        label: 'Yes, send reports',
      },
      {
        areSent: false,
        label: 'No, send nothing',
      },
    ],
    line: 'Reports are off',
    note: 'Nothing is sent before a yes. Change your answer at any time, at the top right.',
    title: ['Tell us what', 'goes wrong?'],
  },
};
