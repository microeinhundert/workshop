import { Array, Function, Option, Predicate, Record, Tuple } from 'effect';
import { type RefObject, useLayoutEffect, useRef, useState } from 'react';

import { type Box, connectionPath } from '#src/features/map/model/connection-path.ts';
import type { Connection } from '#src/features/map/model/connection.ts';

/**
 * A line as it is drawn.
 */
interface DrawnConnection extends Pick<Connection, 'from' | 'to'> {
  readonly path: string;
}

/**
 * The lines, and the element that they and their blocks stand in.
 */
interface ConnectionPaths {
  readonly chart: RefObject<HTMLDivElement | null>;
  readonly drawn: readonly DrawnConnection[];
}

/**
 * What can move a line: each block of the map says which one it is.
 */
const blocksIn = (chart: HTMLDivElement) => {
  return Array.fromIterable(chart.querySelectorAll<HTMLElement>('[data-block]'));
};

/**
 * Where each block stands inside of the chart.
 */
const boxesIn = (
  chart: HTMLDivElement,
): {
  readonly [key: string]: Box;
} => {
  const frame = chart.getBoundingClientRect();

  return Record.fromEntries(
    Array.map(blocksIn(chart), (block) => {
      const { bottom, left, right, top } = block.getBoundingClientRect();

      return Tuple.make(block.dataset.block ?? '', {
        bottom: bottom - frame.top,
        left: left - frame.left,
        right: right - frame.left,
        top: top - frame.top,
      });
    }),
  );
};

/**
 * The lines between the blocks where they stand now. The stylesheet says whether the columns stand side by side.
 */
const drawnIn = (chart: HTMLDivElement, connections: readonly Connection[]) => {
  const boxes = boxesIn(chart);
  const isWide = getComputedStyle(chart).getPropertyValue('--map-columns') === '3';

  return Array.getSomes(
    Array.map(connections, (connection) => {
      return Option.all({
        from: Record.get(boxes, connection.from),
        to: Record.get(boxes, connection.to),
      }).pipe(
        Option.flatMap((ends) => {
          return connectionPath(connection.kind, ends, isWide);
        }),
        Option.map((path): DrawnConnection => {
          return {
            from: connection.from,
            path,
            to: connection.to,
          };
        }),
      );
    }),
  );
};

/**
 * Keeps the lines at their blocks, whatever moves these: a press that opens one, another window, the typeface as it
 * arrives, or a document that changes. Each of them changes the size of a block or of the chart.
 */
export const useConnectionPaths = (connections: readonly Connection[]): ConnectionPaths => {
  const chart = useRef<HTMLDivElement>(null);
  const [drawn, setDrawn] = useState<readonly DrawnConnection[]>([]);

  useLayoutEffect(() => {
    const element = chart.current;

    if (Predicate.isNull(element)) {
      return Function.constVoid;
    }

    // It also calls once for everything it starts to watch.
    const observer = new ResizeObserver(() => {
      setDrawn(drawnIn(element, connections));
    });

    observer.observe(element);
    Array.forEach(blocksIn(element), (block) => {
      observer.observe(block);
    });

    return () => {
      observer.disconnect();
    };
  }, [connections]);

  return {
    chart,
    drawn,
  };
};
