import { Array, Option, Record } from 'effect';
import { type PropsWithChildren, type ReactElement, useId } from 'react';

import { TIP } from '#src/features/map/model/connection-path.ts';
import { undrawnIn } from '#src/features/map/model/drawn-connections.ts';
import { blocksOf, type FlowMapDescription, type MapBlock } from '#src/features/map/model/flow-map-description.ts';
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
        <marker id={tip} markerHeight={TIP.size} markerUnits="userSpaceOnUse" markerWidth={TIP.size} orient="auto" refX={TIP.pointX} refY={TIP.pointY} viewBox={`0 0 ${TIP.size} ${TIP.size}`}>
          <path d={TIP.path} />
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
            {Array.map(blocksOf(group), (block) => {
              return <PlacedBlock block={block} key={block.id} layout={layout} undrawn={undrawn} />;
            })}
          </div>
        );
      })}
    </div>
  );
};
