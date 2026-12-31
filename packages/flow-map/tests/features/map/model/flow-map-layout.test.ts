import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Order, pipe, Record } from 'effect';

import { EXAMPLE_MAP, LATER_ATTACHMENT } from '#.storybook/example-map.ts';
import { type FlowMapLayout, flowMapLayout } from '#src/features/map/model/flow-map-layout.ts';
import { type PlaceId, placeId } from '#src/features/map/model/place-id.ts';

/**
 * The example at a width, everything on it as high as given.
 */
const layoutAt = (width: number, heightOf: (id: PlaceId) => number) => {
  return flowMapLayout(EXAMPLE_MAP, {
    heightOf,
    width,
  });
};

/**
 * Everything is 100 high, but what hangs on a block is as high as given.
 */
const attachmentAs = (height: number) => {
  return (id: PlaceId) => {
    if (id !== LATER_ATTACHMENT.id) {
      return 100;
    }

    return height;
  };
};

/**
 * From where to where each part reaches, across and down.
 */
const reachesIn = ({ boxes }: FlowMapLayout) => {
  return pipe(
    Record.toEntries(boxes),
    Array.map(([id, { bottom, left, right, top }]) => {
      return `${id}: ${left} to ${right}, ${top} to ${bottom}`;
    }),
    Array.sort(Order.String),
  );
};

describe('The layout of a map', () => {
  it('puts the columns side by side, and what hangs on a block level with its middle', () => {
    const layout = layoutAt(798, attachmentAs(40));

    assert.deepStrictEqual(layout.undrawn, []);
    assert.strictEqual(layout.height, 224);
    assert.deepStrictEqual(reachesIn(layout), ['dough: 244 to 554, 0 to 100', 'morning: 0 to 200, 0 to 100', 'ovens: 244 to 554, 124 to 224', 'taste: 598 to 798, 30 to 70', 'wood: 0 to 200, 124 to 224']);
  });

  it('centres a block beside something higher that hangs on it', () => {
    assert.deepStrictEqual(reachesIn(layoutAt(798, attachmentAs(300))), ['dough: 244 to 554, 100 to 200', 'morning: 0 to 200, 0 to 100', 'ovens: 244 to 554, 324 to 424', 'taste: 598 to 798, 0 to 300', 'wood: 0 to 200, 124 to 224']);
  });

  it('puts everything into one column where there is no room, and sets in what hangs on a block', () => {
    const layout = layoutAt(400, Function.constant(100));

    assert.strictEqual(layout.height, 584);
    assert.deepStrictEqual(reachesIn(layout), ['dough: 0 to 400, 248 to 348', 'morning: 0 to 400, 0 to 100', 'ovens: 0 to 400, 484 to 584', 'taste: 44 to 400, 360 to 460', 'wood: 0 to 400, 124 to 224']);
    assert.deepStrictEqual(
      Array.map(layout.connections, ({ from, to }) => {
        return `${from} to ${to}`;
      }),
      ['dough to ovens', 'dough to taste'],
    );
    assert.deepStrictEqual(layout.undrawn, [placeId('wood')]);
  });

  it('is empty without a group', () => {
    const layout = flowMapLayout(
      {
        connections: [],
        groups: [],
      },
      {
        heightOf: Function.constant(100),
        width: 798,
      },
    );

    assert.deepStrictEqual(layout, {
      boxes: {},
      connections: [],
      height: 0,
      undrawn: [],
    });
  });
});
