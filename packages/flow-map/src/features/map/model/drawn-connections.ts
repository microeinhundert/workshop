import { Array } from 'effect';

import { blocksOf, type MapConnection, type MapGroup } from '#src/features/map/model/flow-map-description.ts';

/**
 * How a line runs: along a sequence of blocks, aside from any, or to what hangs on a block.
 */
export type ConnectionKind = 'along' | 'aside' | 'attachment';

/**
 * A line of the map, before anybody knows where its ends stand.
 */
interface DrawnConnection extends Pick<MapConnection, 'from' | 'to'> {
  readonly kind: ConnectionKind;
}

/**
 * All lines of a map: those of the description, and one to everything that hangs on a block.
 */
export const drawnConnections = (groups: readonly MapGroup[], connections: readonly MapConnection[]): readonly DrawnConnection[] => {
  const betweenBlocks = Array.map(connections, ({ from, isInSequence, to }): DrawnConnection => {
    return {
      from,
      kind: isInSequence ? 'along' : 'aside',
      to,
    };
  });

  const toAttachments = Array.flatMap(groups, (group) => {
    return Array.flatMap(blocksOf(group), ({ attachments, id: from }) => {
      return Array.map(attachments, ({ id }): DrawnConnection => {
        return {
          from,
          kind: 'attachment',
          to: id,
        };
      });
    });
  });

  return [...betweenBlocks, ...toAttachments];
};
