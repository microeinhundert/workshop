import { expect } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { Ground } from '#.storybook/surroundings.tsx';
import { Note } from '#src/shared/ui/note.tsx';

/**
 * What belongs to the buttons beside it: what follows from pressing one, or that a press did not work.
 *
 * - `plain` explains and stays quiet. `alert` stands behind a bar and is as loud as a fact, and nothing else looks so.
 * - An alert says what happened and then what to do, in two lines of about one length.
 * - It is on the page also while it says nothing, or a screen reader would miss what comes.
 *
 * @summary Explains the buttons beside it, or says that a press did not work; for work that goes on, take the status.
 */
const meta = preview.meta({
  args: {
    lines: ['Turned off, the Launcher stops at once.', 'An open Stage reports until you close it.'],
    tone: 'plain',
  },
  component: Note,
  decorators: [
    (Story) => {
      return (
        <Ground>
          <Story />
        </Ground>
      );
    },
  ],
  title: 'Parts/Note',
});

/**
 * What follows from pressing a button.
 */
export const Plain = meta.story();

/**
 * What became of a press that did not work, in the longest words there are.
 */
export const Alert = meta.story({
  args: {
    lines: ['The Stage is no longer on this computer.', 'Close the Launcher and open it again to download it.'],
    tone: 'alert',
  },
  tags: ['picture'],
});

Alert.test('is told to a screen reader', async ({ canvas }) => {
  await expect(canvas.getByRole('status')).toHaveTextContent('The Stage is no longer on this computer. Close the Launcher and open it again to download it.');
});

/**
 * Nothing to say yet, with its place already there.
 */
export const Silent = meta.story({
  args: {
    lines: [],
  },
});

Silent.test('is there before it speaks', async ({ canvas }) => {
  await expect(canvas.getByRole('status')).toBeEmptyDOMElement();
});
