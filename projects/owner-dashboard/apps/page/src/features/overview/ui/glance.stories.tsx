import { DocumentIdSchema } from '@microeinhundert/owner-dashboard-documents';
import { Option } from 'effect';
import { expect } from 'storybook/test';

import { EXAMPLE_NOW, exampleMoment } from '#.storybook/example-moments.ts';
import preview from '#.storybook/preview.ts';
import { Glance } from '#src/features/overview/ui/glance.tsx';

/**
 * When the owner is needed, when all is done, and what is used of the budget.
 *
 * @summary Three figures to plan a day with, each where it is known. A figure of one entry stands with it.
 */
const meta = preview.meta({
  args: {
    appointment: Option.some({
      expected: {
        from: exampleMoment('2026-04-15T12:00:00Z'),
        to: exampleMoment('2026-04-15T14:00:00Z'),
      },
      holds: Option.some('the pictures of the shop'),
      title: 'Taste the new cakes',
    }),
    now: EXAMPLE_NOW,
    status: Option.some({
      checkedAt: Option.none(),
      id: DocumentIdSchema.make('now'),
      line: Option.some({
        from: exampleMoment('2026-04-16T13:00:00Z'),
        note: Option.some('Four sessions are left.'),
        to: exampleMoment('2026-04-16T19:00:00Z'),
      }),
      usage: Option.some({
        note: Option.some('It lasts until Sunday.'),
        percent: 41,
        resetsAt: Option.none(),
      }),
    }),
  },
  component: Glance,
  title: 'Overview/Glance',
});

/**
 * All three are known.
 */
export const Main = meta.story({
  tags: ['picture'],
});

/**
 * More is used than there was, and nothing else is known.
 */
export const OverBudget = meta.story({
  args: {
    appointment: Option.none(),
    status: Option.some({
      checkedAt: Option.none(),
      id: DocumentIdSchema.make('now'),
      line: Option.none(),
      usage: Option.some({
        note: Option.none(),
        percent: 104,
        resetsAt: Option.none(),
      }),
    }),
  },
  name: 'Over budget',
  tags: ['picture'],
});

/**
 * Nothing is known.
 */
export const Nothing = meta.story({
  args: {
    appointment: Option.none(),
    status: Option.none(),
  },
  tags: ['!autodocs'],
});

Nothing.test('shows nothing', async ({ canvas }) => {
  await expect(canvas.queryByRole('region')).toBeNull();
});
