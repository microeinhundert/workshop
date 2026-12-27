import type { ReactElement } from 'react';

/**
 * Props of {@link Note}.
 */
interface NoteProps {
  /**
   * What the note says.
   */
  readonly text: string;
}

/**
 * A line of text, drawn by its contributor's stylesheet alone.
 */
export const Note = ({ text }: NoteProps): ReactElement => {
  return <p>{text}</p>;
};
