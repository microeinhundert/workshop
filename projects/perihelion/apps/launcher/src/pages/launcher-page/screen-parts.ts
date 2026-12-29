import { Array, ByteSize, type Option, Schema } from 'effect';

import type { OpeningQuestion } from '#src/pages/launcher-page/opening-fields.ts';
import type { NameLight } from '#src/shared/ui/name.tsx';
import type { TitleTone } from '#src/shared/ui/title.tsx';

/**
 * What a button of the page does: agrees to reports or declines them, closes the page about them, answers the warning
 * of flashing light, with the flashes as they are or softened, moves the Launcher to where it can update itself, begins
 * the Show, takes it back to its beginning, skips its Opening, pauses it or plays it, restarts the Launcher for a newer
 * one, begins the installation again, or starts the Stage or closes it.
 */
export type ScreenCommand = 'agree' | 'begin' | 'close' | 'decline' | 'flash' | 'move' | 'pause' | 'play' | 'restart' | 'retry' | 'rewind' | 'skip' | 'soften' | 'start' | 'stop';

/**
 * How much a button asks to be pressed: the step most people take next, of which a screen has one at most, a step
 * beside it, or a way out that stays quiet.
 */
type ActionRank = 'main' | 'other' | 'quiet';

/**
 * A button of a screen: what it does, what it says, and how much it asks to be pressed.
 */
export interface ScreenAction {
  readonly command: ScreenCommand;
  readonly label: string;
  readonly rank: ActionRank;
}

/**
 * The name of a screen about the Stage, which stays the same while only its numbers change.
 */
export type StageKey =
  | 'archive-damaged'
  | 'beginning'
  | 'checking'
  | 'closing'
  | 'disk-full'
  | 'downloading'
  | 'flash-warning'
  | 'library-unusable'
  | 'lost'
  | 'port-taken'
  | 'ready'
  | 'running'
  | 'source-unknown'
  | 'source-unreachable'
  | 'starting'
  | 'unpacking'
  | 'version-list-untrusted'
  | 'version-mismatch'
  | 'version-missing';

/**
 * The name of a screen: one about the Stage, the question of reports, or their settings.
 */
export type ScreenKey = 'question' | 'reports' | StageKey;

/**
 * What goes on while a screen is shown: nothing, work of unknown length, a download, the Opening, whose rest counts
 * down, or the Show's 90 seconds.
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
  Opening: {
    secondsLeft: Schema.Finite,
  },
  Show: {
    seconds: Schema.Finite,
  },
  Work: {},
});

/**
 * What goes on while a screen is shown.
 */
export type ScreenProgress = typeof ScreenProgress.Type;

/**
 * What every screen has: its buttons, its name, and how the Stage shines through the app's name. The main button is the
 * first, but for one that joins the others while the screen stands: it comes last, so that none of them moves.
 */
interface ScreenBase<Key extends ScreenKey> {
  readonly actions: readonly ScreenAction[];
  readonly key: Key;
  readonly light: NameLight;
}

/**
 * A screen to look at while something goes on: the name in its light, a sentence or two, and the title with what can
 * be done.
 */
export interface PosterScreen<Key extends ScreenKey = ScreenKey> extends ScreenBase<Key> {
  readonly kind: 'poster';
  readonly progress: ScreenProgress;
  readonly title: string;
  /**
   * What that means for the person, a sentence each.
   */
  readonly words: readonly string[];
}

/**
 * A screen to read and to decide on, below which the name stands cropped.
 */
export interface PageScreen<Key extends ScreenKey = ScreenKey> extends ScreenBase<Key> {
  /**
   * What the facts are about, where they do not say so themselves.
   */
  readonly caption: Option.Option<string>;
  /**
   * What to know before a button is pressed, or what to do, each fact in its lines. The first stands over the buttons.
   */
  readonly facts: readonly (readonly string[])[];
  readonly kind: 'page';
  /**
   * What matters most, in its lines.
   */
  readonly lead: readonly string[];
  /**
   * What follows from pressing a button, in its lines, where the facts do not say so.
   */
  readonly note: Option.Option<readonly string[]>;
  /**
   * What the person fills in, which stands in place of the facts, none on a page that asks for nothing.
   */
  readonly question: Option.Option<OpeningQuestion>;
  /**
   * The title in its two lines. Every page has two, so all of them are set in one size.
   */
  readonly title: readonly [string, string];
  readonly tone: TitleTone;
}

/**
 * One screen of the Launcher.
 */
export type LauncherScreen<Key extends ScreenKey = ScreenKey> = PageScreen<Key> | PosterScreen<Key>;

/**
 * A screen about the Stage.
 */
export type StageScreen = LauncherScreen<StageKey>;

/**
 * The title of a screen as one sentence.
 */
export const titleOf = (screen: LauncherScreen): string => {
  if (screen.kind !== 'poster') {
    return Array.join(screen.title, ' ');
  }

  return screen.title;
};

/**
 * How many bytes a megabyte has, as the Mac counts it.
 */
const MEGABYTE = 1_000_000;

/**
 * How many bytes a gigabyte has, as the Mac counts it.
 */
const GIGABYTE = 1_000_000_000;

/**
 * Writes amounts in the unit that fits the largest of them, so amounts beside each other share it. The digit after the
 * point is always there, so the words beside a growing amount stand still.
 */
const amountsUpTo = (largest: number) => {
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

/**
 * Writes how much room a disk lacks, rounded up: whoever frees what it says has freed enough.
 */
export const roomAmount = (missing: number) => {
  const unit = missing >= GIGABYTE ? GIGABYTE : MEGABYTE;
  const step = unit / 10;
  const room = Math.ceil(missing / step) * step;

  return amountsUpTo(room)(room);
};

/**
 * How much of a download has arrived: in both amounts, as a part from 0 to 1, and in percent. What is not all there
 * yet is never called so.
 */
export const arrivedOf = (received: number, size: number) => {
  const amount = amountsUpTo(size);
  const part = received / size;

  return {
    amount: `${amount(received)} of ${amount(size)}`,
    part,
    percent: `${Math.floor(part * 100)}%`,
  };
};
