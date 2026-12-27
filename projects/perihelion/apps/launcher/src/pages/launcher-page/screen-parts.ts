import { ByteSize, Schema } from 'effect';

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
 * The line above a screen's words: nothing, work of unknown length, a download, or the Show's 90 seconds.
 */
export const ScreenLine = Schema.TaggedUnion({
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
 * The line above a screen's words.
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
  readonly line: ScreenLine;
  /**
   * How much of the picture of the Stage is lit, from 0, dark, to 1, its whole width.
   */
  readonly lit: number;
  readonly text: string;
  readonly title: string;
}

/**
 * What a screen is unless it says otherwise: dark, without a line and without a button.
 */
export const DARK_SCREEN: Pick<LauncherScreen, 'actions' | 'line' | 'lit'> = {
  actions: [],
  line: ScreenLine.cases.None.make({}),
  lit: 0,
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
