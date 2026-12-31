import { DocumentIdSchema } from '@microeinhundert/owner-dashboard-documents';
import { Option } from 'effect';

import { EXAMPLE_ISSUE } from '#.storybook/github-examples.ts';
import type { Task } from '#src/features/tasks/model/task.ts';

/**
 * A task that is due and says little.
 */
export const AWNING: Task = {
  after: Option.none(),
  changedAt: Option.none(),
  expected: Option.none(),
  group: Option.some('now'),
  holds: Option.some('the pictures of the shop'),
  id: DocumentIdSchema.make('awning'),
  links: [EXAMPLE_ISSUE],
  more: Option.none(),
  note: Option.none(),
  order: Option.some(1),
  status: Option.none(),
  steps: [],
  title: Option.some('Choose the colour of the awning'),
  waits: Option.none(),
  why: Option.some('The page takes its first colour from it.'),
};

/**
 * A task that is due, with commands.
 */
export const LABELS: Task = {
  ...AWNING,
  holds: Option.none(),
  id: DocumentIdSchema.make('labels'),
  links: [],
  more: Option.some('The printer has to be on, and labels have to be in it.'),
  note: Option.some('It takes about a minute.'),
  order: Option.some(2),
  steps: [
    {
      code: ['bakery labels --check'],
      text: Option.some('See whether the printer answers:'),
    },
    {
      code: ['bakery labels --print bread'],
      text: Option.some('Print them:'),
    },
  ],
  title: Option.some('Print the new labels'),
  waits: Option.some('the shop to be closed'),
  why: Option.some('The labels in the shop still have the old prices.'),
};

/**
 * A task for any time.
 */
export const OVEN: Task = {
  ...AWNING,
  group: Option.some('any'),
  holds: Option.none(),
  id: DocumentIdSchema.make('oven'),
  title: Option.some('Say when the oven is free'),
  why: Option.some('Then cakes could be ordered for the same day.'),
};

/**
 * A task nobody has planned yet.
 */
export const MENU: Task = {
  ...OVEN,
  group: Option.some('later'),
  id: DocumentIdSchema.make('menu'),
  title: Option.some('Write the menu for the summer'),
};

/**
 * A task that is done.
 */
export const DONE: Task = {
  ...LABELS,
  id: DocumentIdSchema.make('done'),
  status: Option.some('done'),
  title: Option.some('Order the card reader'),
};
