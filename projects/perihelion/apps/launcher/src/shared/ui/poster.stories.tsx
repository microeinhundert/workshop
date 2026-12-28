import { Function } from 'effect';
import { expect } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { EmptyWindow, SMALLEST_WINDOW, WINDOW_PARAMETERS } from '#.storybook/surroundings.tsx';
import { ButtonCommand } from '#src/shared/ui/button.tsx';
import { Figure } from '#src/shared/ui/figure.tsx';
import { Lead } from '#src/shared/ui/lead.tsx';
import { Note } from '#src/shared/ui/note.tsx';
import { Poster } from '#src/shared/ui/poster.tsx';
import { Title } from '#src/shared/ui/title.tsx';

/**
 * A screen to look at while something goes on. A person who has to know something before they press takes a page.
 *
 * - It is read from below: the title is the largest, and over it stand the one or two sentences that explain it.
 * - What can be done stands beside the title: one slab, or a quiet way out, or both. There are never two slabs.
 * - What became of a refused press takes the place of the sentences, so that nothing else moves.
 * - The name over it carries the state. The story leaves its room empty.
 *
 * @summary A screen to watch while something goes on; where there is something to know first, take the page.
 */
const meta = preview.meta({
  args: {
    actions: <ButtonCommand buttonRef={null} isBusy={false} label="Start" look="slab" onPress={Function.constVoid} size="normal" />,
    alert: null,
    figure: null,
    timeline: null,
    title: (
      <Title describedBy="words" titleRef={null} tone="plain">
        The Stage is ready
      </Title>
    ),
    words: (
      <>
        <Lead lines={['Version 1.4.0 opens in its own window.']} tone="plain" />
        <Lead lines={['You play the Show from here.']} tone="quiet" />
      </>
    ),
    wordsAnchor: 'words',
  },
  component: Poster,
  decorators: [
    (Story) => {
      return (
        <EmptyWindow>
          <Story />
        </EmptyWindow>
      );
    },
  ],
  parameters: WINDOW_PARAMETERS,
  title: 'Parts/Poster',
});

/**
 * With one thing to do.
 */
export const WithSlab = meta.story();

/**
 * With a figure at the end of its title and what has arrived over it, both of which count.
 */
export const Counting = meta.story({
  args: {
    actions: null,
    figure: <Figure isDecorative={false} part={0.98} text="98 %" />,
    title: (
      <Title describedBy="words" titleRef={null} tone="plain">
        Downloading the Stage
      </Title>
    ),
    words: (
      <>
        <Lead lines={['You can close the Launcher at any time.']} tone="plain" />
        <Lead lines={['The download picks up where it left off.']} tone="quiet" />
        <Lead lines={['108.8 GB of 110.8 GB']} tone="amount" />
      </>
    ),
  },
  tags: ['picture'],
});

/**
 * With a slab and a way out, and the longest pair of sentences.
 */
export const WithWayOut = meta.story({
  args: {
    actions: (
      <>
        <ButtonCommand buttonRef={null} isBusy={false} label="Close the Stage" look="quiet" onPress={Function.constVoid} size="normal" />
        <ButtonCommand buttonRef={null} isBusy={false} label="Pause" look="slab" onPress={Function.constVoid} size="normal" />
      </>
    ),
    words: (
      <>
        <Lead lines={['Its window was closed, or it stopped answering.']} tone="plain" />
        <Lead lines={['Start it again, and the Show plays from the beginning.']} tone="quiet" />
      </>
    ),
  },
  name: 'With way out',
});

WithWayOut.test('keeps its sentences apart in the smallest window', SMALLEST_WINDOW, async ({ canvas }) => {
  const first = canvas.getByText('Its window was closed, or it stopped answering.').getBoundingClientRect();
  const second = canvas.getByText('Start it again, and the Show plays from the beginning.').getBoundingClientRect();

  await expect(second.left - first.right).toBeGreaterThanOrEqual(24);
});

/**
 * A press that did not work, in the place of the sentences.
 */
export const Refused = meta.story({
  args: {
    alert: <Note lines={['The Stage is no longer on this computer.', 'Close the Launcher and open it again to download it.']} tone="alert" />,
    words: null,
  },
});
