import preview from '#.storybook/preview.ts';
import { Note } from '#src/note.tsx';

/**
 * A note of this contributor.
 */
const meta = preview.meta({
  args: {
    text: 'Clipped',
  },
  component: Note,
});

/**
 * The note as it is.
 */
export const Main = meta.story();
