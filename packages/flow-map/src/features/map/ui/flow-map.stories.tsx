import { Array } from 'effect';
import { expect, waitFor } from 'storybook/test';

import { EXAMPLE_MAP, STILL_MAP } from '#.storybook/example-map.ts';
import preview from '#.storybook/preview.ts';
import { FlowMap } from '#src/features/map/ui/flow-map.tsx';

/**
 * Work as groups of blocks, with lines for what leads to what.
 *
 * @summary Shows how work hangs together. A list is better where nothing waits for anything else.
 */
const meta = preview.meta({
  args: {
    description: EXAMPLE_MAP,
  },
  component: FlowMap,
  parameters: {
    layout: 'padded',
  },
  title: 'Map/Map',
});

/**
 * A group with its line, a block beside it and something that hangs on a block.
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

/**
 * Whether two lengths have a piece in common, each given by its start and its end.
 */
const isOverlapping = ([start, end]: readonly [number, number], [otherStart, otherEnd]: readonly [number, number]) => {
  return start < otherEnd && otherStart < end;
};

/**
 * The parts of the map that cover one another.
 */
const coveredIn = (canvasElement: HTMLElement) => {
  const places = Array.fromIterable(canvasElement.querySelectorAll<HTMLElement>('[data-place]'));

  return Array.flatMap(places, (place, index) => {
    const own = place.getBoundingClientRect();

    return Array.filter(Array.drop(places, index + 1), (other) => {
      const box = other.getBoundingClientRect();

      return isOverlapping([own.top, own.bottom], [box.top, box.bottom]) && isOverlapping([own.left, own.right], [box.left, box.right]);
    });
  });
};

Main.test('joins the blocks, and moves everything when one is opened', async ({ canvas, canvasElement, userEvent }) => {
  await waitFor(async () => {
    await expect(pathsIn(canvasElement)).toHaveLength(3);
  });
  const before = pathsIn(canvasElement);

  await userEvent.click(
    canvas.getByRole('button', {
      name: 'Show 3 steps',
    }),
  );
  await waitFor(async () => {
    await expect(pathsIn(canvasElement)).not.toEqual(before);
  });
  await expect(coveredIn(canvasElement)).toEqual([]);
});

/**
 * As a reader sees it who set all text larger and its spacing wider.
 */
export const LargeText = meta.story({
  decorators: [
    (Story) => {
      return (
        <>
          <style>{'.flow-map * { font-size: 28px !important; letter-spacing: 0.12em !important; line-height: 1.5 !important; word-spacing: 0.16em !important; }'}</style>
          <Story />
        </>
      );
    },
  ],
  name: 'Large text',
  tags: ['picture'],
});

LargeText.test('covers nothing', async ({ canvasElement }) => {
  await waitFor(async () => {
    await expect(pathsIn(canvasElement)).toHaveLength(3);
    await expect(coveredIn(canvasElement)).toEqual([]);
  });
});

/**
 * On a phone all blocks stand in one column, and the lines run along their side.
 */
export const Phone = meta.story({
  globals: {
    viewport: {
      value: 'small',
    },
  },
  tags: ['picture'],
});

Phone.test('says in words what no line shows there', async ({ canvas }) => {
  await expect(canvas.getAllByText('Leads to: Heat the ovens')).toHaveLength(2);
});

/**
 * Nothing on this map folds away, so an image of it looks the same.
 */
export const Still = meta.story({
  args: {
    description: STILL_MAP,
  },
  tags: ['picture'],
});

Still.test('offers no press where nothing is behind it', async ({ canvas }) => {
  await expect(canvas.queryAllByRole('button')).toEqual([]);
  await expect(canvas.getByText('Taste the first loaf')).toBeVisible();
});

/**
 * The same on a phone.
 */
export const StillPhone = meta.story({
  args: {
    description: STILL_MAP,
  },
  globals: {
    viewport: {
      value: 'small',
    },
  },
  name: 'Still, phone',
  tags: ['picture'],
});
