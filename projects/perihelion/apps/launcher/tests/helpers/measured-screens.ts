import { LONGEST_ARTIST_NAME } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, String } from 'effect';

import { filled, type FilledField, LONGEST_NAME, LONGEST_SAID } from '#tests/helpers/filled-fields.ts';
import { BEGINNING, DOWNLOADING, HELD_SCREENS, type HeldStateMaker, LOST, OPENING, PLAYING, PORT_TAKEN, READY, WARNING } from '#tests/helpers/held-screens.ts';

/**
 * What lies where the Launcher keeps the answer about reports: a yes, a no, nothing yet, or something that keeps it
 * from being written down.
 */
export type KeptAnswer = 'agreed' | 'blocked' | 'declined' | 'none';

/**
 * A press on the way to a screen: what is written before it, the words of the button or the switch, and those that show
 * once it was answered.
 */
export interface PressedButton {
  readonly button: string;
  readonly fills?: readonly FilledField[];
  readonly role?: 'button' | 'switch';
  readonly shown: string;
}

/**
 * A screen to measure: the answer that was given before, its name, the presses that lead to it, and the state the
 * stand-in is held in.
 */
export interface MeasuredScreen {
  readonly answer: KeptAnswer;
  readonly name: string;
  readonly presses: readonly PressedButton[];
  readonly state: HeldStateMaker;
}

/**
 * Presses a button whose command the Stage refuses.
 */
const refused = (button: string): PressedButton => {
  return {
    button,
    shown: 'or close the Stage and start it again.',
  };
};

/**
 * Presses a button that starts a Stage which is gone.
 */
const missed = (button: string): PressedButton => {
  return {
    button,
    shown: 'Close the Launcher and open it again to download it.',
  };
};

/**
 * Presses a button whose answer cannot be written down.
 */
const unkept = (button: string): PressedButton => {
  return {
    button,
    shown: 'or look whether this computer has room left.',
  };
};

/**
 * Every screen about the Stage.
 */
const STAGE_SCREENS = Array.map(HELD_SCREENS, ({ name, state }): MeasuredScreen => {
  return {
    answer: 'agreed',
    name,
    presses: [],
    state,
  };
});

/**
 * Every command that can be refused, on each kind of screen it stands on.
 */
const REFUSED_SCREENS: readonly MeasuredScreen[] = [
  {
    answer: 'agreed',
    name: 'a ready Stage that is gone',
    presses: [missed('Start the Stage')],
    state: READY,
  },
  {
    answer: 'agreed',
    name: 'a closed Stage that is gone',
    presses: [missed('Start it again')],
    state: LOST,
  },
  {
    answer: 'agreed',
    name: 'a failure whose Stage is gone',
    presses: [missed('Start the Stage')],
    state: PORT_TAKEN,
  },
  {
    answer: 'agreed',
    name: 'a refused pause',
    presses: [refused('Pause')],
    state: PLAYING,
  },
  {
    answer: 'agreed',
    name: 'a refused answer to the warning',
    presses: [refused('Use full flashes')],
    state: WARNING,
  },
  {
    answer: 'agreed',
    name: 'a skip without an answer',
    presses: [
      {
        button: 'Skip',
        shown: 'try again, or close the Stage and start it again.',
      },
    ],
    state: OPENING,
  },
  {
    answer: 'agreed',
    name: 'a refused start of the longest names',
    presses: [
      {
        ...refused('Start the Show'),
        fills: filled(LONGEST_NAME, LONGEST_SAID),
      },
    ],
    state: BEGINNING,
  },
  {
    answer: 'agreed',
    name: 'an Opening whose choice could not be kept',
    presses: [
      {
        button: 'Opening',
        role: 'switch',
        shown: 'Your choice holds, but could not be saved.',
      },
    ],
    state: BEGINNING,
  },
  {
    answer: 'agreed',
    name: 'names that are too long',
    presses: [
      {
        button: 'Start the Show',
        fills: filled(String.repeat(LONGEST_NAME, 2), String.repeat(LONGEST_NAME, 2)),
        shown: `Shorten it by ${LONGEST_ARTIST_NAME} characters.`,
      },
    ],
    state: BEGINNING,
  },
  {
    answer: 'agreed',
    name: 'names nobody can see',
    presses: [
      {
        button: 'Start the Show',
        fills: filled('\u200B', '\u200B'),
        shown: 'Type something that shows.',
      },
    ],
    state: BEGINNING,
  },
  {
    answer: 'agreed',
    name: 'a name the voice cannot read',
    presses: [
      {
        button: 'Start the Show',
        fills: filled('Kygo', '\u0416'),
        shown: 'Use the letters A to Z.',
      },
    ],
    state: BEGINNING,
  },
  {
    answer: 'none',
    name: 'the question while the Stage is gone',
    presses: [missed('Start the Stage')],
    state: READY,
  },
];

/**
 * Every page about reports.
 */
const REPORTS_SCREENS: readonly MeasuredScreen[] = [
  {
    answer: 'none',
    name: 'the question during a download',
    presses: [],
    state: DOWNLOADING,
  },
  {
    answer: 'none',
    name: 'the question beside a ready Stage',
    presses: [],
    state: READY,
  },
  {
    answer: 'none',
    name: 'the question once the Stage has closed',
    presses: [],
    state: LOST,
  },
  {
    answer: 'blocked',
    name: 'a yes that could not be kept',
    presses: [unkept('Yes, send reports')],
    state: READY,
  },
  {
    answer: 'blocked',
    name: 'a no that could not be kept',
    presses: [unkept('No, send nothing')],
    state: READY,
  },
  {
    answer: 'blocked',
    name: 'a no over a playing Show that could not be kept',
    presses: [
      {
        button: 'Reports are off',
        shown: 'Nothing is sent before a yes.',
      },
      unkept('No, send nothing'),
    ],
    state: PLAYING,
  },
  {
    answer: 'none',
    name: 'the question opened over a warning',
    presses: [
      {
        button: 'Reports are off',
        shown: 'Nothing is sent before a yes.',
      },
    ],
    state: WARNING,
  },
  {
    answer: 'blocked',
    name: 'a no over a warning that could not be kept',
    presses: [
      {
        button: 'Reports are off',
        shown: 'Nothing is sent before a yes.',
      },
      unkept('No, send nothing'),
    ],
    state: WARNING,
  },
  {
    answer: 'agreed',
    name: 'reports that are on',
    presses: [
      {
        button: 'Reports are on',
        shown: 'Turned off, the Launcher stops at once.',
      },
    ],
    state: PLAYING,
  },
  {
    answer: 'declined',
    name: 'reports that are off',
    presses: [
      {
        button: 'Reports are off',
        shown: 'The Launcher sends nothing.',
      },
    ],
    state: DOWNLOADING,
  },
];

/**
 * Every screen of the Launcher that can be held still, with its longest texts and every refusal.
 */
export const MEASURED_SCREENS: readonly MeasuredScreen[] = [...STAGE_SCREENS, ...REFUSED_SCREENS, ...REPORTS_SCREENS];
