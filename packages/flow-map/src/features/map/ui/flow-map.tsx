import { Array, Function, Option, Record, Result, Struct } from 'effect';
import { type PropsWithChildren, type ReactElement, useId } from 'react';

import { drawnConnections, isAside } from '#src/features/map/model/drawn-connections.ts';
import type { FlowMapDescription, MapBlock } from '#src/features/map/model/flow-map-description.ts';
import type { FlowMapLayout, PlacedConnection } from '#src/features/map/model/flow-map-layout.ts';
import type { PlaceId } from '#src/features/map/model/place-id.ts';
import { Attachment } from '#src/features/map/ui/attachment.tsx';
import { Block } from '#src/features/map/ui/block.tsx';
import { GroupSummary } from '#src/features/map/ui/group-summary.tsx';
import { useMapLayout } from '#src/features/map/ui/use-map-layout.ts';

import '#src/features/map/ui/flow-map.css';

/**
 * Props of {@link FlowMap}.
 */
interface FlowMapProps {
  readonly description: FlowMapDescription;
}

/**
 * Props of {@link Place}: what stands there, and where everything stands.
 */
interface PlaceProps extends PropsWithChildren {
  readonly id: PlaceId;
  readonly layout: Option.Option<FlowMapLayout>;
}

/**
 * Puts a part where the layout says, as high as its own text makes it.
 */
const Place = ({ children, id, layout }: PlaceProps) => {
  const style = layout.pipe(
    Option.flatMap(({ boxes }) => {
      return Record.get(boxes, id);
    }),
    Option.map(({ left, right, top }) => {
      return {
        inlineSize: right - left,
        insetBlockStart: top,
        insetInlineStart: left,
      };
    }),
    Option.getOrUndefined,
  );

  return (
    <div className="flow-map-place" data-place={id} style={style}>
      {children}
    </div>
  );
};

/**
 * The lines. Whoever does not see them has them in the words of the blocks.
 */
const Connections = ({ connections }: { readonly connections: readonly PlacedConnection[] }) => {
  const tip = useId();

  return (
    <svg aria-hidden="true" className="flow-map-connections">
      <defs>
        <marker id={tip} markerHeight="8" markerUnits="userSpaceOnUse" markerWidth="8" orient="auto" refX="6" refY="4" viewBox="0 0 8 8">
          <path d="M1 0.8L7 4L1 7.2Z" />
        </marker>
      </defs>
      {Array.map(connections, ({ from, path, to }) => {
        return <path className="flow-map-connection" d={path} key={`${from}, ${to}`} markerEnd={`url(#${tip})`} />;
      })}
    </svg>
  );
};

/**
 * Props of {@link PlacedBlock}: the block, where everything stands, and
 * the blocks from which a line leaves that one column does not show.
 */
interface PlacedBlockProps extends Pick<PlaceProps, 'layout'> {
  readonly block: MapBlock;
  readonly undrawn: readonly PlaceId[];
}

/**
 * A block, and what hangs on it.
 */
const PlacedBlock = ({ block, layout, undrawn }: PlacedBlockProps) => {
  return (
    <>
      <Place id={block.id} layout={layout}>
        <Block block={block} isDrawn={!Array.contains(undrawn, block.id)} />
      </Place>
      {Array.map(block.attachments, (attachment) => {
        return (
          <Place id={attachment.id} key={attachment.id} layout={layout}>
            <Attachment attachment={attachment} />
          </Place>
        );
      })}
    </>
  );
};

/**
 * The blocks from which a line leaves that one column does not show.
 */
const undrawnIn = ({ connections, groups }: FlowMapDescription) => {
  return Array.filterMap(drawnConnections(groups, connections), (connection) => {
    return Result.map(Result.liftPredicate(connection, isAside, Function.constVoid), Struct.get('from'));
  });
};

/**
 * Work as groups of blocks, with lines for what leads to what.
 */
export const FlowMap = ({ description }: FlowMapProps): ReactElement => {
  const { chart, layout, ruler } = useMapLayout(description);
  const undrawn = undrawnIn(description);
  const placed = Option.getOrUndefined(layout);

  return (
    <div
      className="flow-map"
      data-wide={placed?.isWide ?? false}
      ref={chart}
      style={{
        blockSize: placed?.height,
      }}
    >
      <div className="flow-map-ruler" ref={ruler} />
      <Connections connections={placed?.connections ?? []} />
      {Array.map(description.groups, (group) => {
        return (
          <div className="flow-map-group" key={group.id}>
            <Place id={group.id} layout={layout}>
              <GroupSummary group={group} />
            </Place>
            {Array.map([...group.beside, ...group.line], (block) => {
              return <PlacedBlock block={block} key={block.id} layout={layout} undrawn={undrawn} />;
            })}
          </div>
        );
      })}
    </div>
  );
};
