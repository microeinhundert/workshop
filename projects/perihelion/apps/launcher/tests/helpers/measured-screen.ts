import type { FilledField } from '#tests/helpers/filled-fields.ts';
import type { HeldStateMaker } from '#tests/helpers/held-states.ts';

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
export const refused = (button: string): PressedButton => {
  return {
    button,
    shown: 'or close the Stage and start it again.',
  };
};

/**
 * Presses a button that starts a Stage which is gone.
 */
export const missed = (button: string): PressedButton => {
  return {
    button,
    shown: 'Close the Launcher and open it again to download it.',
  };
};

/**
 * Presses a button whose answer cannot be written down.
 */
export const unkept = (button: string): PressedButton => {
  return {
    button,
    shown: 'or look whether this computer has room left.',
  };
};
