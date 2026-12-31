import { Array, Function, Result, Struct } from 'effect';

import { blocksOf, type FlowMapDescription, type MapConnection, type MapGroup } from '#src/features/map/model/flow-map-description.ts';
import type { PlaceId } from '#src/features/map/model/place-id.ts';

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
 * Whether a line has an end beside the line of blocks. One column
 * shows none of these, since they would run through others.
 */
const isAside = ({ kind }: DrawnConnection): boolean => {
  return kind === 'aside';
};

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

/**
 * The blocks from which a line leaves that one column does not show.
 */
export const undrawnIn = ({ connections, groups }: FlowMapDescription): readonly PlaceId[] => {
  return Array.filterMap(drawnConnections(groups, connections), (connection) => {
    return Result.map(Result.liftPredicate(connection, isAside, Function.constVoid), Struct.get('from'));
  });
};
