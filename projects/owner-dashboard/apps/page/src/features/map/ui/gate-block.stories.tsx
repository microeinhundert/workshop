import { Option } from 'effect';
import { expect } from 'storybook/test';

import { EXAMPLE_NOW } from '#.storybook/example-moments.ts';
import { LATER_GATE } from '#.storybook/example-sessions.ts';
import preview from '#.storybook/preview.ts';
import { GateBlock } from '#src/features/map/ui/gate-block.tsx';

/**
 * Where the owner comes in behind a session: a merge or a step.
 *
 * @summary What the owner does, on the map. To tick it, they go to its list.
 */
const meta = preview.meta({
  args: {
    gate: LATER_GATE,
    now: EXAMPLE_NOW,
  },
  component: GateBlock,
  title: 'Map/Gate',
});

/**
 * It comes later.
 */
export const Main = meta.story({
  tags: ['picture'],
});

/**
 * It waits for the owner now, and is opened.
 */
export const Due = meta.story({
  args: {
    gate: {
      ...LATER_GATE,
      expected: Option.none(),
      isDue: true,
      kind: 'merge',
      title: 'Merge: Orders close at six',
      waits: Option.none(),
    },
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', {
        name: 'Merge: Orders close at six',
      }),
    );
  },
  tags: ['picture'],
});

Due.test('says so in words', async ({ canvas }) => {
  await expect(canvas.getByText('Your turn')).toBeVisible();
  await expect(canvas.getByText('Until you do it, this stands still: the cakes in the shop.')).toBeVisible();
});
