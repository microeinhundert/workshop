import { Array, ByteSize, Function, Schema, Struct } from 'effect';

import type { StageLight } from '#src/shared/ui/stage-name.tsx';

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
 * What goes on while a screen is shown: nothing, work of unknown length, a download, or the Show's 90 seconds.
 */
export const ScreenProgress = Schema.TaggedUnion({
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
 * What goes on while a screen is shown.
 */
export type ScreenProgress = typeof ScreenProgress.Type;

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
  readonly progress: ScreenProgress;
  readonly text: string;
  /**
   * The title in its two lines. Every title has two, so all of them are set in one size.
   */
  readonly title: readonly [string, string];
}

/**
 * What a screen is unless it says otherwise: the light is out, nothing goes on and there is nothing to press.
 */
export const DARK_SCREEN: Pick<LauncherScreen, 'actions' | 'light' | 'progress'> = {
  actions: [],
  light: 'out',
  progress: ScreenProgress.cases.None.make({}),
};

/**
 * How much of the name the Stage shines through, from 0 to 1, its whole width: as much as has arrived of a download,
 * and otherwise all of it.
 */
export const litPart = ScreenProgress.match({
  Download: Struct.get('part'),
  None: Function.constant(1),
  Show: Function.constant(1),
  Work: Function.constant(1),
});

/**
 * The title of a screen as one sentence.
 */
export const titleOf = ({ title }: Pick<LauncherScreen, 'title'>): string => {
  return Array.join(title, ' ');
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
