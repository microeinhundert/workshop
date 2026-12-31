import { DocumentIdSchema } from '@microeinhundert/owner-dashboard-documents';
import { Option } from 'effect';
import { expect } from 'storybook/test';

import { EXAMPLE_NOW, exampleMoment } from '#.storybook/example-moments.ts';
import { EXAMPLE_PULL_REQUEST } from '#.storybook/github-examples.ts';
import { inBand } from '#.storybook/in-band.tsx';
import preview from '#.storybook/preview.ts';
import type { LogEntry } from '#src/features/log/model/log-entry.ts';
import { LogSection } from '#src/features/log/ui/log-section.tsx';

/**
 * An entry of an ordinary morning.
 */
const MERGED: LogEntry = {
  at: Option.some(exampleMoment('2026-04-15T08:42:00Z')),
  id: DocumentIdSchema.make('merged'),
  links: [EXAMPLE_PULL_REQUEST],
  text: Option.some('The basket keeps its bread overnight.'),
};

/**
 * An entry of the day before.
 */
const YESTERDAY: LogEntry = {
  at: Option.some(exampleMoment('2026-04-14T16:10:00Z')),
  id: DocumentIdSchema.make('yesterday'),
  links: [],
  text: Option.some('Opening hours can differ on a holiday.'),
};

/**
 * What happened, the newest first, with the day only where it was not today.
 *
 * @summary The log of the page: what happened and when. What somebody still has to do is no part of it.
 */
const meta = preview.meta({
  args: {
    entries: [YESTERDAY, MERGED],
    now: EXAMPLE_NOW,
  },
  component: LogSection,
  decorators: [inBand],
  title: 'Sections/Log',
});

/**
 * One of today and one of yesterday.
 */
export const Main = meta.story({
  tags: ['picture'],
});

Main.test('puts the newest first', async ({ canvas }) => {
  await expect(canvas.getAllByRole('listitem')[0]).toHaveTextContent('10:42The basket keeps its bread overnight.');
});

/**
 * Entries whose time or text could not be read stand with what is left of them.
 */
export const Incomplete = meta.story({
  args: {
    entries: [
      {
        ...MERGED,
        at: Option.none(),
      },
      {
        ...YESTERDAY,
        text: Option.none(),
      },
    ],
  },
});

/**
 * A text of several lines, on whose first line the time stands.
 */
export const LongText = meta.story({
  args: {
    entries: [
      {
        ...MERGED,
        text: Option.some('The ordering page takes orders for the next day until the oven is lit, tells a customer who comes too late when the next bread is ready, and keeps what they had chosen for that morning.'),
      },
    ],
  },
  name: 'Long text',
  tags: ['picture'],
});
