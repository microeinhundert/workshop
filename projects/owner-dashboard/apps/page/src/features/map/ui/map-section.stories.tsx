import { DocumentIdSchema } from '@microeinhundert/owner-dashboard-documents';
import { Array, Option } from 'effect';
import { expect, waitFor } from 'storybook/test';

import { EXAMPLE_NOW } from '#.storybook/example-moments.ts';
import { LATER_GATE, ORDERING, WAITING_SESSION, WORKING_SESSION } from '#.storybook/example-sessions.ts';
import { inTintedBand } from '#.storybook/in-band.tsx';
import preview from '#.storybook/preview.ts';
import { workMap } from '#src/features/map/model/work-map.ts';
import { MapSection } from '#src/features/map/ui/map-section.tsx';
import { Collection } from '#src/shared/model/collection.ts';

/**
 * A session beside the line, which one of the line waits for.
 */
const BESIDE = {
  ...WAITING_SESSION,
  id: DocumentIdSchema.make('photographs'),
  lane: Option.none(),
  title: Option.some('Photographs of cakes'),
};

/**
 * All sessions of the stories.
 */
const SESSIONS = [
  WORKING_SESSION,
  BESIDE,
  {
    ...WAITING_SESSION,
    after: [WORKING_SESSION.id, BESIDE.id],
  },
];

/**
 * All planned work, stream by stream, with lines for what follows on what and for where the owner comes in.
 *
 * @summary Shows how the work hangs together. What the owner does is in the lists before it.
 */
const meta = preview.meta({
  args: {
    map: workMap({
      gates: [LATER_GATE],
      sessions: SESSIONS,
      streams: [ORDERING],
    }),
    now: EXAMPLE_NOW,
    sessions: Collection.Loaded({
      documents: SESSIONS,
    }),
  },
  component: MapSection,
  decorators: [inTintedBand],
  title: 'Map/Map',
});

/**
 * One stream with its line, a session beside it and a gate.
 */
export const Main = meta.story({
  tags: ['picture'],
});

/**
 * The lines as they are drawn.
 */
const pathsIn = (canvasElement: HTMLElement) => {
  return Array.map(Array.fromIterable(canvasElement.querySelectorAll('.flow-map-connection')), (path) => {
    return path.getAttribute('d');
  });
};

Main.test('joins the blocks, and keeps the lines at them when one grows', async ({ canvas, canvasElement, userEvent }) => {
  await waitFor(async () => {
    await expect(pathsIn(canvasElement)).toHaveLength(3);
  });
  const before = pathsIn(canvasElement);

  await userEvent.click(
    canvas.getByRole('button', {
      name: 'Taste the new cakes',
    }),
  );
  await waitFor(async () => {
    await expect(pathsIn(canvasElement)).not.toEqual(before);
  });
});

/**
 * On a phone all blocks stand in one column, and the lines run along their side.
 */
export const Phone = meta.story({
  globals: {
    viewport: {
      value: 'wholeSmall',
    },
  },
  tags: ['picture'],
});

/**
 * Nothing is planned any more.
 */
export const Nothing = meta.story({
  args: {
    map: workMap({
      gates: [],
      sessions: [],
      streams: [],
    }),
  },
});

/**
 * The documents are lost.
 */
export const Missing = meta.story({
  args: {
    map: workMap({
      gates: [],
      sessions: [],
      streams: [],
    }),
    sessions: Collection.Failed(),
  },
});
