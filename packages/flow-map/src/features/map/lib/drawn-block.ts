import { Array, Option } from 'effect';

import { drawnMarks, drawnStatus, drawnWarning } from '#src/features/map/lib/drawn-chips.ts';
import { drawnDetail, drawnText } from '#src/features/map/lib/drawn-text.ts';
import { type Frame, narrower } from '#src/features/map/lib/frame.ts';
import type { MapBlock } from '#src/features/map/model/flow-map-description.ts';
import type { Look } from '#src/features/map/model/look.ts';
import { inRows, type Piece, piled, withRoom } from '#src/features/map/model/piece.ts';
import { type Ground, onGround } from '#src/features/map/model/shapes.ts';

/**
 * The colours on a block that goes on now, and on any other.
 */
const colorsOn = ({ color }: Look, isActive: boolean) => {
  if (isActive) {
    return {
      chip: color('color-chip-on-working'),
      ink: color('color-on-working'),
      mark: color('color-on-working'),
      quiet: color('color-on-working-quiet'),
    };
  }

  return {
    chip: color('color-chip'),
    ink: color('color-ink'),
    mark: color('color-ink-quiet'),
    quiet: color('color-ink-quiet'),
  };
};

/**
 * What lies behind a block: blue while it goes on.
 */
const groundOf = ({ color, shadows, size }: Look, isActive: boolean): Ground => {
  const radius = size('radius-block');

  if (isActive) {
    return {
      color: color('color-working'),
      edge: Option.none(),
      radius,
      shadows: shadows('shadow-working'),
    };
  }

  return {
    color: color('color-surface'),
    edge: Option.some(color('color-line')),
    radius,
    shadows: shadows('shadow-block'),
  };
};

/**
 * What a block says, and its marks.
 */
const partsOf = (frame: Frame, { details, isActive, lead, links, next, status, title, warning }: MapBlock) => {
  const { chip, ink, mark, quiet } = colorsOn(frame.look, isActive);

  const name = drawnText(frame, title, {
    color: ink,
    spacing: 'spacing-name',
    step: isActive ? 'name' : 'body',
    weight: 600,
  });

  return {
    details: Array.map([...details, ...Option.toArray(next)], (text) => {
      return drawnDetail(frame, text, quiet);
    }),
    marks: drawnMarks(frame, links, {
      ground: chip,
      ink: mark,
    }),
    name,
    over: Option.map(status, (text) => {
      return drawnStatus(frame, text, ink);
    }),
    under: Option.map(lead, (text) => {
      return drawnDetail(frame, text, ink);
    }),
    warning: Option.map(warning, (text) => {
      return drawnWarning(frame, text);
    }),
  };
};

/**
 * All that stands on a block. A name alone leaves the rest of its line to the marks.
 */
const contentOf = (frame: Frame, block: MapBlock): Piece => {
  const { size } = frame.look;
  const { details, marks, name, over, under, warning } = partsOf(frame, block);

  if (block.isActive) {
    const below = Option.map(
      marks,
      withRoom({
        above: size('space-part'),
      }),
    );

    return piled([...Option.toArray(over), name, ...Option.toArray(under), ...details, ...Array.getSomes([warning, below])]);
  }

  const first = inRows([...Option.toArray(over), name, ...Array.getSomes([under, warning, marks])], {
    gap: size('space-entry'),
    isSpread: true,
    rowGap: 0,
    width: frame.width,
  });

  return piled([first, ...details]);
};

/**
 * One piece of work.
 */
export const drawnBlock = (frame: Frame, block: MapBlock): Piece => {
  const { size } = frame.look;
  const above = size('space-part');
  const beside = size('space-entry');

  const content = withRoom(contentOf(narrower(frame, 2 * beside), block), {
    above,
    below: above,
    beside,
  });

  return onGround(
    {
      ...content,
      width: frame.width,
    },
    groundOf(frame.look, block.isActive),
  );
};
