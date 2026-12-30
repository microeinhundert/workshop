import { Function, Option } from 'effect';
import type { Ref } from 'react';

import type { FieldName } from '#src/pages/launcher-page/opening-fields.ts';
import type { ScreenCommand } from '#src/pages/launcher-page/screen-parts.ts';

/**
 * What the buttons of one place are worked with, and what became of a press on them.
 */
export interface ButtonHands {
  /**
   * The commands whose buttons take no press just now, since one like them is under way.
   */
  readonly busyCommands: readonly ScreenCommand[];
  readonly onCommand: (command: ScreenCommand) => void;
  /**
   * What to say of the last command, a sentence each, where it was given here and refused.
   */
  readonly refusal: Option.Option<readonly string[]>;
}

/**
 * What a screen is worked with, and what became of it: everything a screen takes beside what it shows.
 */
export interface ScreenHands extends ButtonHands {
  /**
   * What holds the fields, so that the keyboard can be taken to one.
   */
  readonly fieldRefs: { readonly [Name in FieldName]: Ref<HTMLInputElement> };
  /**
   * What works the button beside the notice of the header, which stays while the screens change.
   */
  readonly notice: ButtonHands;
  /**
   * The hand was taken from the timeline before it let go.
   */
  readonly onCancel: () => void;
  /**
   * Follows what the person types in a field.
   */
  readonly onField: (name: FieldName, value: string) => void;
  /**
   * Follows the hand on the timeline, in seconds of the Show.
   */
  readonly onHold: (seconds: number) => void;
  /**
   * The person has turned the Opening on or off.
   */
  readonly onOpening: (isPlayed: boolean) => void;
  /**
   * The hand has let go of the timeline, at this second of the Show.
   */
  readonly onRelease: (seconds: number) => void;
}

/**
 * The hands of buttons that only stand to be looked at.
 */
const NO_BUTTON_HANDS: ButtonHands = {
  busyCommands: [],
  onCommand: Function.constVoid,
  refusal: Option.none(),
};

/**
 * The hands of a screen that only stands to be looked at, such as one that goes.
 */
export const NO_HANDS: ScreenHands = {
  ...NO_BUTTON_HANDS,
  fieldRefs: {
    artist: null,
    sayAs: null,
  },
  notice: NO_BUTTON_HANDS,
  onCancel: Function.constVoid,
  onField: Function.constVoid,
  onHold: Function.constVoid,
  onOpening: Function.constVoid,
  onRelease: Function.constVoid,
};
