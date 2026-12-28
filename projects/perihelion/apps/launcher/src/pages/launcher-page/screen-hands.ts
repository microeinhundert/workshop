import { Function, Option } from 'effect';
import type { Ref } from 'react';

import type { FieldName } from '#src/pages/launcher-page/opening-fields.ts';
import type { ScreenCommand } from '#src/pages/launcher-page/screen-parts.ts';

/**
 * What a screen is worked with, and what became of it: everything a screen takes beside what it shows.
 */
export interface ScreenHands {
  /**
   * The commands whose buttons take no press just now, since one like them is under way.
   */
  readonly busyCommands: readonly ScreenCommand[];
  /**
   * What holds the fields, so that the keyboard can be taken to one.
   */
  readonly fieldRefs: { readonly [Name in FieldName]: Ref<HTMLInputElement> };
  /**
   * The hand was taken from the timeline before it let go.
   */
  readonly onCancel: () => void;
  readonly onCommand: (command: ScreenCommand) => void;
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
  /**
   * What to say of the last command, a sentence each, where it was refused.
   */
  readonly refusal: Option.Option<readonly string[]>;
}

/**
 * The hands of a screen that only stands to be looked at, such as one that goes.
 */
export const NO_HANDS: ScreenHands = {
  busyCommands: [],
  fieldRefs: {
    artist: null,
    sayAs: null,
  },
  onCancel: Function.constVoid,
  onCommand: Function.constVoid,
  onField: Function.constVoid,
  onHold: Function.constVoid,
  onOpening: Function.constVoid,
  onRelease: Function.constVoid,
  refusal: Option.none(),
};
