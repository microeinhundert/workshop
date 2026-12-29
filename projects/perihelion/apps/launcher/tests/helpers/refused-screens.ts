import { LONGEST_ARTIST_NAME } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { String } from 'effect';

import { filled, LONGEST_NAME, LONGEST_SAID } from '#tests/helpers/filled-fields.ts';
import { MISMATCHED_MOVABLE, MISMATCHED_READY, READY_MOVABLE, READY_RESTARTABLE } from '#tests/helpers/held-launcher-screens.ts';
import { BEGINNING, LOST, OPENING, PLAYING, PORT_TAKEN, READY, WARNING } from '#tests/helpers/held-states.ts';
import { type MeasuredScreen, missed, refused } from '#tests/helpers/measured-screen.ts';

/**
 * Every command that can be refused, on each kind of screen it stands on.
 */
export const REFUSED_SCREENS: readonly MeasuredScreen[] = [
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
