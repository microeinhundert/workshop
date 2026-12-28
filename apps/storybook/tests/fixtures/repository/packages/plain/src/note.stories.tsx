import preview from '#.storybook/preview.ts';
import { Note } from '#src/note.tsx';

/**
 * A note of this contributor, from `note.tsx`.
 *
 * @summary Says one thing in plain words.
 */
const meta = preview.meta({
  args: {
    isHidden: false,
    text: 'Plain',
  },
  component: Note,
});

/**
 * The note as it is.
 */
export const Main = meta.story();

/**
 * The note in a window of its own size, which it fills on its docs page too.
 */
export const Windowed = meta.story({
  globals: {
    viewport: {
      value: 'small',
    },
  },
  parameters: {
    docs: {
      story: {
        height: '30rem',
      },
    },
  },
});
