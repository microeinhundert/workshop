import { Array, Option } from 'effect';
import type { ReactElement } from 'react';

import type { ButtonHands } from '#src/pages/launcher-page/screen-hands.ts';
import { Note } from '#src/shared/ui/note.tsx';

/**
 * Props of {@link ScreenNote}: what explains the buttons of a screen, and what became of a refused command.
 */
interface ScreenNoteProps extends Pick<ButtonHands, 'refusal'> {
  readonly note: Option.Option<readonly string[]>;
}

/**
 * What explains the buttons of a screen, or in its place what became of a refused command.
 */
export const ScreenNote = ({ note, refusal }: ScreenNoteProps): ReactElement => {
  if (Option.isSome(refusal)) {
    return <Note lines={refusal.value} tone="alert" />;
  }

  return <Note lines={Option.getOrElse(note, Array.empty)} tone="plain" />;
};
