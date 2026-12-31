import { DocumentIdSchema } from '@microeinhundert/owner-dashboard-documents';
import { Option } from 'effect';
import { expect, fn } from 'storybook/test';

import { EXAMPLE_NOW, exampleMoment } from '#.storybook/example-moments.ts';
import { EXAMPLE_PULL_REQUEST } from '#.storybook/github-examples.ts';
import { inBand } from '#.storybook/in-band.tsx';
import preview from '#.storybook/preview.ts';
import type { Merge } from '#src/features/merges/model/merge.ts';
import { MergeSection } from '#src/features/merges/ui/merge-section.tsx';
import { Collection } from '#src/shared/model/collection.ts';

/**
 * One that can be merged now.
 */
const BASKET: Merge = {
  after: Option.none(),
  changedAt: Option.none(),
  expected: Option.none(),
  id: DocumentIdSchema.make('basket'),
  kind: Option.none(),
  links: [],
  order: Option.some(1),
  pullRequest: Option.some(EXAMPLE_PULL_REQUEST),
  state: Option.some('ready'),
  ticked: Option.none(),
  title: Option.some('The basket keeps its bread'),
  untested: ['With a hundred kinds of bread', 'On a phone without a network'],
  waits: Option.none(),
  why: Option.some('Whoever comes back finds what they had chosen.'),
};

/**
 * One that the owner says is merged.
 */
const TICKED: Merge = {
  ...BASKET,
  id: DocumentIdSchema.make('ticked'),
  order: Option.some(2),
  ticked: Option.some(true),
  title: Option.some('Orders close at six'),
};

/**
 * One that comes later.
 */
const LATER: Merge = {
  ...BASKET,
  expected: Option.some({
    from: exampleMoment('2026-04-15T12:00:00Z'),
    to: exampleMoment('2026-04-15T14:00:00Z'),
  }),
  id: DocumentIdSchema.make('later'),
  order: Option.some(3),
  state: Option.some('waiting'),
  title: Option.some('Pictures of cakes'),
  untested: [],
  waits: Option.some('the photographs'),
  why: Option.some('A cake sells by its look.'),
};

/**
 * One that publishes.
 */
const RELEASE: Merge = {
  ...BASKET,
  id: DocumentIdSchema.make('release'),
  kind: Option.some('release'),
  title: Option.some('Version 2 of the ordering page'),
  untested: [],
  why: Option.some('Brings the basket to every shop.'),
};

/**
 * What only the owner merges.
 *
 * @summary The pull requests that wait for the owner. Anything else that waits for them is a step.
 */
const meta = preview.meta({
  args: {
    elsewhere: Option.none(),
    merges: Collection.Loaded({
      documents: [BASKET, TICKED, LATER, RELEASE],
    }),
    now: EXAMPLE_NOW,
    onChange: fn<() => void>(),
  },
  component: MergeSection,
  decorators: [inBand],
  title: 'Sections/Merges',
});

/**
 * One is ready, one is ticked, one comes later, and a release waits.
 */
export const Main = meta.story({
  tags: ['picture'],
});

Main.test('tells of a tick', async ({ args, canvas, userEvent }) => {
  await userEvent.click(
    canvas.getByRole('checkbox', {
      name: 'I merged: The basket keeps its bread',
    }),
  );
  await expect(args.onChange).toHaveBeenCalledOnce();
});

/**
 * Nothing is ready, and the list says what comes next.
 */
export const NothingReady = meta.story({
  args: {
    merges: Collection.Loaded({
      documents: [LATER],
    }),
  },
  name: 'Nothing ready',
});

NothingReady.test('says what comes next', async ({ canvas }) => {
  await expect(canvas.getByText('Next comes Pictures of cakes. I notify you when it is ready.')).toBeVisible();
});

/**
 * The documents are lost.
 */
export const Missing = meta.story({
  args: {
    merges: Collection.Failed(),
  },
});

/**
 * With nothing but an ID and a state that could be read.
 */
export const Incomplete = meta.story({
  args: {
    merges: Collection.Loaded({
      documents: [
        {
          ...BASKET,
          order: Option.none(),
          pullRequest: Option.none(),
          title: Option.none(),
          untested: [],
          why: Option.none(),
        },
      ],
    }),
  },
});
