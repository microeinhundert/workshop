import type { ReactElement } from 'react';

/**
 * Props of {@link Note}.
 */
interface NoteProps {
  /**
   * Whether the note is kept from the page.
   */
  readonly isHidden: boolean;
  /**
   * What the note says.
   */
  readonly text: string;
}

/**
 * A line of text, drawn by its contributor's stylesheet alone.
 */
export const Note = ({ isHidden, text }: NoteProps): ReactElement => {
  return <p hidden={isHidden}>{text}</p>;
};
