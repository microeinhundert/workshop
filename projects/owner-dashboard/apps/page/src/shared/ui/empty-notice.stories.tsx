import { expect } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { Collection } from '#src/shared/model/collection.ts';
import { EmptyNotice } from '#src/shared/ui/empty-notice.tsx';

/**
 * Stands where a list is empty, and says what that means.
 *
 * @summary Tells an empty list that is good news from one that is lost.
 */
const meta = preview.meta({
  args: {
    collection: Collection.Loaded({
      documents: ['One that is done'],
    }),
    text: 'Next comes Pictures of cakes. I notify you when it is ready.',
    title: 'All merged',
  },
  component: EmptyNotice,
  parameters: {
    layout: 'padded',
  },
  title: 'Parts/Empty notice',
});

/**
 * Nothing is left to do.
 */
export const Main = meta.story({
  tags: ['picture'],
});

/**
 * The documents are lost, so there may be something to do.
 */
export const Missing = meta.story({
  args: {
    collection: Collection.Failed(),
  },
  tags: ['picture'],
});

/**
 * A collection that holds nothing is lost as well: a session never leaves one bare.
 */
export const Bare = meta.story({
  args: {
    collection: Collection.Loaded({
      documents: [],
    }),
  },
  tags: ['!autodocs'],
});

Bare.test('never looks done', async ({ canvas }) => {
  await expect(
    canvas.getByRole('heading', {
      name: 'This list is missing',
    }),
  ).toBeVisible();
});

/**
 * Before the documents have arrived nobody knows, so it says nothing.
 */
export const Loading = meta.story({
  args: {
    collection: Collection.Loading(),
  },
  tags: ['!autodocs'],
});

Loading.test('says nothing', async ({ canvas }) => {
  await expect(canvas.queryByRole('heading')).toBeNull();
});
