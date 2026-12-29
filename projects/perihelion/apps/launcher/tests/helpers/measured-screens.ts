import { Array } from 'effect';

import { MISMATCHED_MOVABLE, MISMATCHED_READY, READY_MOVABLE, READY_RESTARTABLE } from '#tests/helpers/held-launcher-screens.ts';
import { HELD_SCREENS } from '#tests/helpers/held-screens.ts';
import { DOWNLOADING, type HeldStateMaker, LOST, LOST_UNPACKING, LOST_WAITING, PLAYING, PORT_TAKEN, READY, WARNING } from '#tests/helpers/held-states.ts';

/**
 * What lies where the Launcher keeps the answer about reports: a yes, a no, nothing yet, or something that keeps it
 * from being written down.
 */
export type KeptAnswer = 'agreed' | 'blocked' | 'declined' | 'none';

/**
 * A press on the way to a screen: the words of the button, and those that show once it was answered.
 */
export interface PressedButton {
  readonly button: string;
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
    presses: [refused('Play with full flashes')],
    state: WARNING,
  },
  {
    answer: 'agreed',
    name: 'a refused restart',
    presses: [
      {
        button: 'Restart to update',
        shown: 'It tries again at the next start.',
      },
    ],
    state: MISMATCHED_READY,
  },
  {
    answer: 'agreed',
    name: 'a refused restart beside a ready Stage',
    presses: [
      {
        button: 'New Launcher ready',
        shown: 'It opens the next time you start the Launcher.',
      },
      {
        button: 'Restart to update',
        shown: 'It tries again at the next start.',
      },
    ],
    state: READY_RESTARTABLE,
  },
  {
    answer: 'agreed',
    name: 'a move to where another Launcher lies',
    presses: [
      {
        button: 'Launcher can’t update',
        shown: 'A copy in the Applications folder can update itself.',
      },
      {
        button: 'Move to Applications',
        shown: 'Quit to open it, or delete it and try again.',
      },
    ],
    state: READY_MOVABLE,
  },
  {
    answer: 'agreed',
    name: 'a move that failed',
    presses: [
      {
        button: 'Move to Applications',
        shown: 'Drag it to Applications, and open it there.',
      },
    ],
    state: MISMATCHED_MOVABLE,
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
    answer: 'none',
    name: 'the question while a newer Stage is unpacked',
    presses: [],
    state: LOST_UNPACKING,
  },
  {
    answer: 'none',
    name: 'the question while a newer Launcher waits for room',
    presses: [],
    state: LOST_WAITING,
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
