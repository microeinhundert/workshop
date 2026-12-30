import { Array } from 'effect';

import { HELD_SCREENS } from '#tests/helpers/held-screens.ts';
import { DOWNLOADING, LOST, LOST_UNPACKING, LOST_WAITING, PLAYING, READY, WARNING } from '#tests/helpers/held-states.ts';
import { type MeasuredScreen, unkept } from '#tests/helpers/measured-screen.ts';
import { REFUSED_SCREENS } from '#tests/helpers/refused-screens.ts';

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
