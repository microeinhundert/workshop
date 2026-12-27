import { ByteSize, Schema } from 'effect';

import type { StageLight } from '#src/shared/ui/stage-picture.tsx';

/**
 * What a button of a screen does: begins the installation again, starts the Stage, closes it, or answers the warning
 * of flashing light, with the flashes softened or as they are.
 */
export type ScreenCommand = 'flash' | 'retry' | 'soften' | 'start' | 'stop';

/**
 * A button of a screen: what it does and what it says.
 */
export interface ScreenAction {
  readonly command: ScreenCommand;
  /**
   * Whether it is the step most people take next, of which a screen has one at most.
   */
  readonly isMain: boolean;
  readonly label: string;
}

/**
 * What a screen asks to be noticed for, by a sign above its title: nothing, trouble that stopped the Launcher, or a
 * warning that waits for the person's decision.
 */
export type ScreenSign = 'none' | 'trouble' | 'warning';

/**
 * The line between a screen's words and its buttons: at rest, work of unknown length, a download, a download that is
 * done, or the Show's 90 seconds.
 */
export const ScreenLine = Schema.TaggedUnion({
  Done: {},
  Download: {
    amount: Schema.String,
    /**
     * How much has arrived, from 0 to 1.
     */
    part: Schema.Finite,
    percent: Schema.String,
  },
  None: {},
  Show: {
    isPlaying: Schema.Boolean,
    seconds: Schema.Finite,
  },
  Work: {},
});

/**
 * The line between a screen's words and its buttons.
 */
export type ScreenLine = typeof ScreenLine.Type;

/**
 * One screen of the Launcher: what is going on, what that means for the person, and what they can do next.
 */
export interface LauncherScreen {
  readonly actions: readonly ScreenAction[];
  /**
   * The name of the screen, which stays the same while only its numbers change.
   */
  readonly key: string;
  readonly light: StageLight;
  readonly line: ScreenLine;
  /**
   * How much of the picture of the Stage is lit, from 0, dark, to 1, its whole width.
   */
  readonly lit: number;
  readonly sign: ScreenSign;
  readonly text: string;
  readonly title: string;
}

/**
 * What a screen is unless it says otherwise: dark, with its line at rest, without a sign and without a button.
 */
export const DARK_SCREEN: Pick<LauncherScreen, 'actions' | 'light' | 'line' | 'lit' | 'sign'> = {
  actions: [],
  light: 'out',
  line: ScreenLine.cases.None.make({}),
  lit: 0,
  sign: 'none',
};

/**
 * What every screen of trouble is: dark, with the sign of it.
 */
export const TROUBLE_SCREEN: typeof DARK_SCREEN = {
  ...DARK_SCREEN,
  sign: 'trouble',
};

/**
 * How many bytes a gigabyte has, as the Mac counts it.
 */
const GIGABYTE = 1_000_000_000;

/**
 * Writes amounts in the unit that fits the largest of them, so amounts beside each other share it. The digit after the
 * point is always there, so the words beside a growing amount stand still.
 */
export const amountsUpTo = (largest: number) => {
  const unit = largest >= GIGABYTE ? 'GB' : 'MB';

  return (bytes: number): string => {
    return ByteSize.format(ByteSize.bytes(bytes), {
      precision: 1,
      system: 'decimal',
      trailingZeros: true,
      unit,
    });
  };
};
