import { expect } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { Ground } from '#.storybook/surroundings.tsx';
import { Lines } from '#src/shared/ui/lines.tsx';

/**
 * Text that breaks where it is meant to, and is still read as one.
 * Every other part of text is made of it, and gives it its type.
 *
 * - Give each sentence a line of its own, or break a short text where its thought does.
 * - Never break a text to make it fit: a line without room breaks once more by itself, evenly.
 *
 * @summary Breaks a text where its thought does, inside a part of text; a screen takes those parts instead.
 */
const meta = preview.meta({
  args: {
    lines: ['Turned off, the Launcher stops at once.', 'An open Stage reports until you close it.'],
  },
  component: Lines,
  decorators: [
    (Story) => {
      return (
        <Ground>
          <p className="surroundings-column">
            <Story />
          </p>
        </Ground>
      );
    },
  ],
  title: 'Parts/Lines',
});

/**
 * Two sentences.
 */
export const Two = meta.story({
  tags: ['picture'],
});

Two.test('is read as one text, with a space between its lines', async ({ canvasElement }) => {
  await expect(canvasElement).toHaveTextContent('Turned off, the Launcher stops at once. An open Stage reports until you close it.');
});

/**
 * One line that finds no room, and breaks evenly.
 */
export const Long = meta.story({
  args: {
    lines: ['The Launcher keeps the Stage in its own folder, but couldn’t read or write there.'],
  },
});
