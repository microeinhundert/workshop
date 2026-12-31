import { Array, Option } from 'effect';
import { expect } from 'storybook/test';

import { ORDERING } from '#.storybook/example-sessions.ts';
import { inTintedBand } from '#.storybook/in-band.tsx';
import preview from '#.storybook/preview.ts';
import { StreamSummary } from '#src/features/map/ui/stream-summary.tsx';

/**
 * What a stream is for and how far it is, as a number, as a bar and, at a press, ticket by ticket.
 *
 * @summary The head of a stream on the map. The bar shows in colour what the list says in words.
 */
const meta = preview.meta({
  args: {
    stream: ORDERING,
  },
  component: StreamSummary,
  decorators: [inTintedBand],
  title: 'Map/Stream',
});

/**
 * With its tickets folded away.
 */
export const Main = meta.story({
  tags: ['picture'],
});

/**
 * With its tickets shown.
 */
export const Opened = meta.story({
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', {
        name: 'Show 3\u00A0tickets',
      }),
    );
  },
  tags: ['picture'],
});

Opened.test('says in words how far each of them is', async ({ canvas }) => {
  const items = canvas.getAllByRole('listitem');

  await expect(
    Array.map(items, ({ textContent }) => {
      return textContent;
    }),
  ).toEqual(['Done: Opening hours', 'In work: The basket on a phone', 'To do: Orders for the same day']);
});

/**
 * Without tickets, as what belongs to no stream.
 */
export const NoTickets = meta.story({
  args: {
    stream: {
      ...ORDERING,
      tickets: [],
      title: Option.none(),
    },
  },
  name: 'No tickets',
});
