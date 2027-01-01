import { DocumentIdSchema } from '@microeinhundert/owner-dashboard-documents';
import { Option } from 'effect';
import { expect } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { Entry } from '#src/shared/ui/entry.tsx';
import { WaitingEntries } from '#src/shared/ui/waiting-entries.tsx';

/**
 * The one that stands at the top of the page.
 */
const NEXT = {
  id: DocumentIdSchema.make('opening-hours'),
  name: 'Opening hours',
};

/**
 * What waits for the owner, each in the order it is done.
 *
 * @summary What waits, without the one that stands at the top of the page.
 */
const meta = preview.meta({
  args: {
    elsewhere: Option.some(NEXT.id),
    entryFor: ({ id, name }: typeof NEXT) => {
      return <Entry action={null} key={id} level={3} mark={null} name={name} state="open" />;
    },
    isOrdered: true,
    items: [
      NEXT,
      {
        id: DocumentIdSchema.make('receipts'),
        name: 'A receipt by mail',
      },
    ],
  },
  component: WaitingEntries<typeof NEXT>,
  parameters: {
    layout: 'padded',
  },
  title: 'Parts/Waiting entries',
});

/**
 * The one at the top of the page is not said twice.
 */
export const Main = meta.story();

Main.test('leaves out the one that stands at the top', async ({ canvas }) => {
  await expect(
    canvas.getByRole('heading', {
      name: 'A receipt by mail',
    }),
  ).toBeVisible();
  await expect(
    canvas.queryByRole('heading', {
      name: 'Opening hours',
    }),
  ).toBeNull();
});

/**
 * Where nothing else waits, the list says where the last one is.
 */
export const NothingElse = meta.story({
  args: {
    items: [NEXT],
  },
});
