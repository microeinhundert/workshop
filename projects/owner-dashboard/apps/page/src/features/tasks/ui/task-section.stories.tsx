import { Option } from 'effect';
import { expect, fn } from 'storybook/test';

import { AWNING, DONE, LABELS, MENU, OVEN } from '#.storybook/example-tasks.ts';
import { inBand } from '#.storybook/in-band.tsx';
import preview from '#.storybook/preview.ts';
import { TaskSection } from '#src/features/tasks/ui/task-section.tsx';
import { Collection } from '#src/shared/model/collection.ts';

/**
 * What only the owner can do beside a merge.
 *
 * @summary What waits for the owner. What was decided without them, and only stands to be read, is a decision.
 */
const meta = preview.meta({
  args: {
    elsewhere: Option.none(),
    onChange: fn<() => void>(),
    onMap: [],
    tasks: Collection.Loaded({
      documents: [AWNING, LABELS, OVEN, MENU, DONE],
    }),
  },
  component: TaskSection,
  decorators: [inBand],
  title: 'Sections/Tasks',
});

/**
 * Two are due, one is for any time, and one is not planned yet.
 */
export const Main = meta.story({
  tags: ['picture'],
});

Main.test('shows the steps of a task at a press that says how many commands they hold', async ({ canvas, userEvent }) => {
  await userEvent.click(
    canvas.getByRole('button', {
      name: 'Show the 2 commands',
    }),
  );
  await expect(canvas.getByText('bakery labels --check')).toBeVisible();
});

Main.test('tells of a tick', async ({ args, canvas, userEvent }) => {
  await userEvent.click(
    canvas.getByRole('checkbox', {
      name: 'Mark done: Choose the colour of the awning',
    }),
  );
  await expect(args.onChange).toHaveBeenCalledOnce();
});

/**
 * With the steps open, as the owner reads them.
 */
export const Opened = meta.story({
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', {
        name: 'Show the 2 commands',
      }),
    );
  },
  tags: ['picture'],
});

/**
 * Nothing waits for the owner.
 */
export const AllDone = meta.story({
  args: {
    tasks: Collection.Loaded({
      documents: [DONE],
    }),
  },
  name: 'All done',
});

AllDone.test('says so', async ({ canvas }) => {
  await expect(
    canvas.getByRole('heading', {
      name: 'All done',
    }),
  ).toBeVisible();
});

/**
 * The documents are lost.
 */
export const Missing = meta.story({
  args: {
    tasks: Collection.Failed(),
  },
});

/**
 * With nothing but an ID and a group that could be read.
 */
export const Incomplete = meta.story({
  args: {
    tasks: Collection.Loaded({
      documents: [
        {
          ...AWNING,
          holds: Option.none(),
          links: [],
          title: Option.none(),
          why: Option.none(),
        },
      ],
    }),
  },
});

/**
 * What is not planned yet stands on the map.
 */
export const OnTheMap = meta.story({
  args: {
    onMap: [MENU.id],
    tasks: Collection.Loaded({
      documents: [AWNING, MENU],
    }),
  },
  name: 'On the map',
  tags: ['!autodocs'],
});

OnTheMap.test('has it there alone', async ({ canvas }) => {
  await expect(
    canvas.queryByRole('heading', {
      name: 'Not planned yet',
    }),
  ).toBeNull();
});
