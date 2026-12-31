import { Array, Option, Record } from 'effect';

import { connectionPath } from '#src/features/map/model/connection-path.ts';
import { drawnConnections } from '#src/features/map/model/drawn-connections.ts';
import { blocksOf, type FlowMapDescription, type MapAttachment, type MapBlock, type MapGroup } from '#src/features/map/model/flow-map-description.ts';
import { ATTACHMENT_GAP, BLOCK_GAP, CONNECTION_GAP, GROUP_GAP, LINE_COLUMN_SHARE, WIDE_FROM } from '#src/features/map/model/map-sizes.ts';
import type { PlaceId } from '#src/features/map/model/place-id.ts';
import { below, besideCentred, besideFromTop, type Box, type Column, type Part, single } from '#src/features/map/model/stacked.ts';

/**
 * What the place of everything hangs on, beside the description.
 */
interface FlowMapSpace {
  /**
   * How high a group's summary, a block or an attachment is at the width it has, by its ID.
   */
  readonly heightOf: (id: PlaceId) => number;
  readonly width: number;
}

/**
 * A line as it is drawn, as an SVG path.
 */
export interface PlacedConnection {
  readonly from: PlaceId;
  readonly path: string;
  readonly to: PlaceId;
}

/**
 * Where everything on a map stands.
 */
export interface FlowMapLayout {
  readonly boxes: {
    readonly [id: PlaceId]: Box;
  };
  readonly connections: readonly PlacedConnection[];
  readonly height: number;
  /**
   * Whether the columns stand side by side.
   */
  readonly isWide: boolean;
}

/**
 * The columns of a map: for what stands beside the line, for the line, and for what hangs on it.
 */
interface Columns {
  readonly attachments: Column;
  readonly line: Column;
  readonly side: Column;
}

/**
 * Whether the columns of a map stand side by side at a width.
 */
const isWideMap = (width: number): boolean => {
  return width >= WIDE_FROM;
};

/**
 * The columns that stand side by side.
 */
const wideColumns = (width: number): Columns => {
  const narrow = (width - 2 * CONNECTION_GAP) / (2 + LINE_COLUMN_SHARE);
  const line = narrow * LINE_COLUMN_SHARE;

  return {
    attachments: {
      left: narrow + line + 2 * CONNECTION_GAP,
      width: narrow,
    },
    line: {
      left: narrow + CONNECTION_GAP,
      width: line,
    },
    side: {
      left: 0,
      width: narrow,
    },
  };
};

/**
 * What hangs on a block, one under another.
 */
const attachmentsIn = (attachments: readonly MapAttachment[], column: Column, { heightOf }: FlowMapSpace): Part => {
  return below(
    Array.map(attachments, ({ id }) => {
      return single(id, column, heightOf(id));
    }),
    ATTACHMENT_GAP,
  );
};

/**
 * Blocks one under another, each with what hangs on it set in below it.
 */
const stackedBlocks = (blocks: readonly MapBlock[], { left, width }: Column, space: FlowMapSpace): readonly Part[] => {
  const setIn = {
    left: left + CONNECTION_GAP,
    width: width - CONNECTION_GAP,
  };

  return Array.map(blocks, ({ attachments, id }) => {
    const block = single(
      id,
      {
        left,
        width,
      },
      space.heightOf(id),
    );

    if (Array.isReadonlyArrayEmpty(attachments)) {
      return block;
    }

    return below([block, attachmentsIn(attachments, setIn, space)], ATTACHMENT_GAP);
  });
};

/**
 * A group whose columns stand side by side.
 */
const wideGroup = ({ beside, id, line }: MapGroup, space: FlowMapSpace): Part => {
  const columns = wideColumns(space.width);

  const lineBlocks = Array.map(line, (block) => {
    return besideCentred(single(block.id, columns.line, space.heightOf(block.id)), attachmentsIn(block.attachments, columns.attachments, space));
  });

  return besideFromTop(below([single(id, columns.side, space.heightOf(id)), ...stackedBlocks(beside, columns.side, space)], BLOCK_GAP), below(lineBlocks, BLOCK_GAP));
};

/**
 * A group in one column.
 */
const narrowGroup = (group: MapGroup, space: FlowMapSpace): Part => {
  const column = {
    left: 0,
    width: space.width,
  };

  return below([single(group.id, column, space.heightOf(group.id)), ...stackedBlocks(blocksOf(group), column, space)], BLOCK_GAP);
};

/**
 * A group, as the width asks for it.
 */
const groupIn = (group: MapGroup, space: FlowMapSpace): Part => {
  if (isWideMap(space.width)) {
    return wideGroup(group, space);
  }

  return narrowGroup(group, space);
};

/**
 * The lines between the blocks where they stand.
 */
const connectionsIn = ({ connections, groups }: FlowMapDescription, boxes: FlowMapLayout['boxes'], isWide: boolean): readonly PlacedConnection[] => {
  return Array.getSomes(
    Array.map(drawnConnections(groups, connections), ({ from, kind, to }) => {
      return Option.all({
        from: Record.get(boxes, from),
        to: Record.get(boxes, to),
      }).pipe(
        Option.flatMap((ends) => {
          return connectionPath(kind, ends, isWide);
        }),
        Option.map((path) => {
          return {
            from,
            path,
            to,
          };
        }),
      );
    }),
  );
};

/**
 * Says where everything on a map stands. It asks no page for anything, so a map without one has the same layout.
 */
export const flowMapLayout = (description: FlowMapDescription, space: FlowMapSpace): FlowMapLayout => {
  const isWide = isWideMap(space.width);

  const groups = Array.map(description.groups, (group) => {
    return groupIn(group, space);
  });

  const { bottom, boxes: placed } = below(groups, GROUP_GAP)(0);

  const boxes = Record.fromEntries(
    Array.map(placed, ({ box, id }) => {
      return [id, box];
    }),
  );

  return {
    boxes,
    connections: connectionsIn(description, boxes, isWide),
    height: bottom,
    isWide,
  };
};
