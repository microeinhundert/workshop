import preview from '#.storybook/preview.ts';
import { Note } from '#src/note.tsx';

/**
 * A page of this contributor about its design system, which has a name of its own in the sidebar.
 */
const meta = preview.meta({
  args: {
    text: 'Ink',
  },
  component: Note,
  tags: ['!autodocs'],
  title: 'Foundations/Colour',
});

/**
 * The one colour there is.
 */
export const Colour = meta.story();
