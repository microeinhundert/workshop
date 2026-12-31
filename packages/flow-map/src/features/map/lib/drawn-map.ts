import { Array, Function, HashMap, Option, pipe, Record, String } from 'effect';

import { drawnAttachment } from '#src/features/map/lib/drawn-attachment.ts';
import { drawnBlock } from '#src/features/map/lib/drawn-block.ts';
import { drawnGroup } from '#src/features/map/lib/drawn-group.ts';
import { type Frame, narrower } from '#src/features/map/lib/frame.ts';
import { TIP } from '#src/features/map/model/connection-path.ts';
import { undrawnIn } from '#src/features/map/model/drawn-connections.ts';
import { blocksOf, type FlowMapDescription, type MapBlock } from '#src/features/map/model/flow-map-description.ts';
import { type FlowMapLayout, flowMapLayout } from '#src/features/map/model/flow-map-layout.ts';
import type { Look } from '#src/features/map/model/look.ts';
import { mapWords } from '#src/features/map/model/map-words.ts';
import type { Piece } from '#src/features/map/model/piece.ts';
import type { PlaceId } from '#src/features/map/model/place-id.ts';
import { blursOf, paint } from '#src/features/map/model/shapes.ts';

/**
 * A drawn map.
 */
interface DrawnMap {
  readonly height: number;
  readonly svg: string;
}

/**
 * The name of the arrow at the end of a line.
 */
const TIP_NAME = 'flow-map-tip';

/**
 * Room for the shadows around the map.
 */
const MARGIN = 24;

/**
 * Makes a text safe inside an attribute.
 */
const escaped = (text: string) => {
  return pipe(text, String.replaceAll('&', '&amp;'), String.replaceAll('<', '&lt;'), String.replaceAll('>', '&gt;'), String.replaceAll('"', '&quot;'));
};

/**
 * What draws a part in the frame it gets, with the ID of its place.
 */
type PlacedDrawer = readonly [PlaceId, (frame: Frame) => Piece];

/**
 * A drawn part with the ID of its place.
 */
type PlacedPiece = readonly [PlaceId, Piece];

/**
 * A block without the words for its lines where these are drawn.
 */
const withDrawnLines = (block: MapBlock, isDrawn: boolean): MapBlock => {
  return {
    ...block,
    next: Option.filter(block.next, () => {
      return !isDrawn;
    }),
  };
};

/**
 * What draws a block, and what draws everything that hangs on it.
 */
const blockDrawers = (block: MapBlock, isDrawn: boolean): readonly PlacedDrawer[] => {
  const shown = withDrawnLines(block, isDrawn);

  const attachments = Array.map(block.attachments, (attachment): PlacedDrawer => {
    return [
      attachment.id,
      (frame) => {
        return drawnAttachment(frame, attachment);
      },
    ];
  });

  return [
    [
      block.id,
      (frame) => {
        return drawnBlock(frame, shown);
      },
    ],
    ...attachments,
  ];
};

/**
 * What draws each part of a map.
 */
const drawersOf = (description: FlowMapDescription, isWide: boolean): readonly PlacedDrawer[] => {
  const undrawn = undrawnIn(description);

  return Array.flatMap(description.groups, (group) => {
    const summary: PlacedDrawer = [
      group.id,
      (frame) => {
        return drawnGroup(frame, group);
      },
    ];

    const blocks = Array.flatMap(blocksOf(group), (block) => {
      return blockDrawers(block, isWide || !Array.contains(undrawn, block.id));
    });

    return [summary, ...blocks];
  });
};

/**
 * Every part of a map, as wide as its column. How wide the columns are does not hang on any height. The order is that
 * of the description, as in the component: a later part lies over the shadow of an earlier one.
 */
const piecesOf = (description: FlowMapDescription, frame: Frame): readonly PlacedPiece[] => {
  const { boxes, isWide } = flowMapLayout(description, {
    heightOf: Function.constant(0),
    width: frame.width,
  });

  return pipe(
    drawersOf(description, isWide),
    Array.map(([id, draw]): PlacedPiece => {
      const { left, right } = Option.getOrThrow(Record.get(boxes, id));

      const piece = draw({
        ...frame,
        width: right - left,
      });

      return [id, piece];
    }),
  );
};

/**
 * The lines, which run under everything else.
 */
const linesOf = ({ color, size }: Look, { connections }: FlowMapLayout) => {
  const paths = Array.map(connections, ({ path }) => {
    return `<path d="${path}" marker-end="url(#${TIP_NAME})"/>`;
  });

  return `<g fill="none" ${paint('stroke', color('color-line-strong'))} stroke-linejoin="round" stroke-width="${size('stroke-control')}">${Array.join(paths, '')}</g>`;
};

/**
 * What the shapes refer to: the arrow of a line and the blur of a shadow.
 */
const definitionsOf = ({ color, shadows }: Look) => {
  const tip = `<marker id="${TIP_NAME}" markerHeight="${TIP.size}" markerUnits="userSpaceOnUse" markerWidth="${TIP.size}" orient="auto" refX="${TIP.pointX}" refY="${TIP.pointY}" viewBox="0 0 ${TIP.size} ${TIP.size}"><path ${paint('fill', color('color-line-strong'))} stroke="none" d="${TIP.path}"/></marker>`;

  return `<defs>${tip}${blursOf([...shadows('shadow-block'), ...shadows('shadow-working')])}</defs>`;
};

/**
 * What stands on the map, each part where the layout puts it.
 */
const partsOf = (pieces: readonly PlacedPiece[], { boxes }: FlowMapLayout) => {
  return pipe(
    pieces,
    Array.map(([id, piece]) => {
      const { left, top } = Option.getOrThrow(Record.get(boxes, id));

      return piece.draw(left, top);
    }),
    Array.join(''),
  );
};

/**
 * Draws a map as SVG. The layout says where everything stands, as it does for the component.
 */
export const drawnMap = (description: FlowMapDescription, frame: Frame): DrawnMap => {
  const { isOpen, look, width } = frame;
  const inner = narrower(frame, 2 * MARGIN);
  const pieces = piecesOf(description, inner);
  const piecesById = HashMap.fromIterable(pieces);

  const layout = flowMapLayout(description, {
    heightOf: (id) => {
      return Option.getOrThrow(HashMap.get(piecesById, id)).height;
    },
    width: inner.width,
  });

  const height = Math.ceil(layout.height + 2 * MARGIN);
  const ground = `<rect width="${width}" height="${height}" ${paint('fill', look.color('color-ground-tinted'))}/>`;
  const map = `<g transform="translate(${MARGIN} ${MARGIN})">${linesOf(look, layout)}${partsOf(pieces, layout)}</g>`;

  return {
    height,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escaped(mapWords(description, isOpen))}">${definitionsOf(look)}${ground}${map}</svg>`,
  };
};
