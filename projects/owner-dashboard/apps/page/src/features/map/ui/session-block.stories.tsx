import { Option } from 'effect';
import { expect } from 'storybook/test';

import { EXAMPLE_NOW, exampleMoment } from '#.storybook/example-moments.ts';
import { WAITING_SESSION, WORKING_SESSION } from '#.storybook/example-sessions.ts';
import preview from '#.storybook/preview.ts';
import { SessionBlock } from '#src/features/map/ui/session-block.tsx';

/**
 * A session on the map: what it does and for how long, or its name alone while it waits.
 *
 * @summary One piece of work of an agent. What waits for the owner is a gate.
 */
const meta = preview.meta({
  args: {
    followers: [],
    now: EXAMPLE_NOW,
    session: WORKING_SESSION,
  },
  component: SessionBlock,
  title: 'Map/Session',
});

/**
 * At work, with the engine.
 */
export const Main = meta.story({
  tags: ['picture'],
});

/**
 * Not begun yet.
 */
export const Waiting = meta.story({
  args: {
    session: {
      ...WAITING_SESSION,
      note: Option.some('Whenever the oven is free.'),
    },
  },
  tags: ['picture'],
});

/**
 * At it for more than twice the usual time.
 */
export const Slow = meta.story({
  args: {
    session: {
      ...WORKING_SESSION,
      engine: Option.none(),
      startedAt: Option.some(exampleMoment('2026-04-15T05:00:00Z')),
    },
  },
  tags: ['picture'],
});

Slow.test('says that it needs a look', async ({ canvas }) => {
  await expect(canvas.getByText('4 h 30 min on it, usual is 1 h 30 min.')).toBeVisible();
  await expect(canvas.getByText('Takes much longer than usual')).toBeVisible();
});

/**
 * On a phone, where no line shows what waits for a session beside the line.
 */
export const NeededFor = meta.story({
  args: {
    followers: [WAITING_SESSION],
    session: {
      ...WORKING_SESSION,
      lane: Option.none(),
    },
  },
  globals: {
    viewport: {
      value: 'small',
    },
  },
  name: 'Needed for',
  tags: ['picture'],
});

/**
 * With nothing but its state that could be read.
 */
export const Incomplete = meta.story({
  args: {
    session: {
      ...WAITING_SESSION,
      links: [],
      state: Option.some('working'),
      title: Option.none(),
    },
  },
});
