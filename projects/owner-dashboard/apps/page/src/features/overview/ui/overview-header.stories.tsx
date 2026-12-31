import { Option } from 'effect';

import { DARK } from '#.storybook/dark.ts';
import preview from '#.storybook/preview.ts';
import { Headline } from '#src/features/overview/model/headline.ts';
import { OverviewHeader } from '#src/features/overview/ui/overview-header.tsx';

/**
 * How much waits for the owner. It is yellow only while something does.
 *
 * @summary The top of the page, once. What stands in it is the next card, and nothing else.
 */
const meta = preview.meta({
  args: {
    children: null,
    headline: Headline.Known({
      mergeCount: 2,
      taskCount: 1,
      workingCount: 3,
    }),
    isCalm: false,
    trust: Option.some({
      isDoubtful: false,
      text: 'Checked 18 minutes ago, at 11:12.',
    }),
  },
  component: OverviewHeader,
  title: 'Overview/Header',
});

/**
 * Three things wait.
 */
export const Main = meta.story({
  tags: ['picture'],
});

/**
 * In the dark only the words are yellow.
 */
export const Dark = meta.story({
  ...DARK,
  tags: ['picture'],
});

/**
 * Nothing waits.
 */
export const Calm = meta.story({
  args: {
    headline: Headline.Known({
      mergeCount: 0,
      taskCount: 0,
      workingCount: 1,
    }),
    isCalm: true,
  },
  tags: ['picture'],
});

/**
 * The last check is too long ago.
 */
export const Doubtful = meta.story({
  args: {
    trust: Option.some({
      isDoubtful: true,
      text: 'This may be out of date. Checked 5 hours ago, at 06:30.',
    }),
  },
  tags: ['picture'],
});

/**
 * Before anything has arrived.
 */
export const Loading = meta.story({
  args: {
    headline: Headline.Loading(),
    isCalm: true,
    trust: Option.none(),
  },
});
