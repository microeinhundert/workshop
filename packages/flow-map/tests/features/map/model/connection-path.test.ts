import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { connectionPath } from '#src/features/map/model/connection-path.ts';
import type { ConnectionKind } from '#src/features/map/model/drawn-connections.ts';

/**
 * A block of 100 by 40 with its corner here.
 */
const boxAt = (left: number, top: number) => {
  return {
    bottom: top + 40,
    left,
    right: left + 100,
    top,
  };
};

/**
 * A line as it should be drawn.
 */
interface DrawnCase {
  readonly ends: Parameters<typeof connectionPath>[1];
  readonly isWide: boolean;
  readonly kind: ConnectionKind;
  readonly name: string;
  readonly path: string;
}

describe('The line between two blocks', () => {
  it.each<DrawnCase>([
    {
      ends: {
        from: boxAt(200, 0),
        to: boxAt(200, 60),
      },
      isWide: true,
      kind: 'along',
      name: 'goes down the middle to the next in line',
      path: 'M250 40V59',
    },
    {
      ends: {
        from: boxAt(200, 60),
        to: boxAt(200, 0),
      },
      isWide: true,
      kind: 'along',
      name: 'goes up to one that stands above',
      path: 'M250 60V41',
    },
    {
      ends: {
        from: boxAt(0, 0),
        to: boxAt(200, 60),
      },
      isWide: true,
      kind: 'aside',
      name: 'bends between the columns, where no block stands',
      path: 'M100 20H150V80H199',
    },
    {
      ends: {
        from: boxAt(200, 0),
        to: boxAt(0, 60),
      },
      isWide: true,
      kind: 'aside',
      name: 'leads to the left as well',
      path: 'M200 20H150V80H101',
    },
    {
      ends: {
        from: boxAt(200, 0),
        to: boxAt(400, 2),
      },
      isWide: true,
      kind: 'attachment',
      name: 'is straight between two blocks on nearly one height',
      path: 'M300 20H399',
    },
    {
      ends: {
        from: boxAt(0, 0),
        to: boxAt(44, 60),
      },
      isWide: false,
      kind: 'attachment',
      name: 'reaches the owner from the side in one column',
      path: 'M22 40V80H43',
    },
    {
      ends: {
        from: boxAt(0, 0),
        to: boxAt(0, 120),
      },
      isWide: false,
      kind: 'along',
      name: 'runs along the side in one column',
      path: 'M22 40V119',
    },
  ])('$name', ({ ends, isWide, kind, path }) => {
    assert.deepStrictEqual(connectionPath(kind, ends, isWide), Option.some(path));
  });

  it('is left out in one column beside the line, where words stand for it', () => {
    const ends = {
      from: boxAt(0, 0),
      to: boxAt(0, 60),
    };

    assert.deepStrictEqual(connectionPath('aside', ends, false), Option.none());
  });
});
