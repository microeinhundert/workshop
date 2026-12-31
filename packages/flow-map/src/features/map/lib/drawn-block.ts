import { Array, Number, Option, pipe, Struct } from 'effect';

import { drawnCard } from '#src/features/map/lib/drawn-card.ts';
import { drawnMarks, drawnStatus, drawnWarning } from '#src/features/map/lib/drawn-chips.ts';
import { drawnDetail, drawnName } from '#src/features/map/lib/drawn-text.ts';
import { type Frame, narrower } from '#src/features/map/lib/frame.ts';
import type { MapBlock, MapLink } from '#src/features/map/model/flow-map-description.ts';
import type { Look } from '#src/features/map/model/look.ts';
import { type Piece, piled, withAside, withRoom } from '#src/features/map/model/piece.ts';
import type { Ground } from '#src/features/map/model/shapes.ts';

/**
 * The colours on a block that goes on now, and on any other.
 */
const colorsOn = ({ color }: Look, isActive: boolean) => {
  if (isActive) {
    return {
      alarm: {
        ground: color('color-alarm'),
        ink: color('color-on-alarm'),
      },
      chip: color('color-chip-on-working'),
      ink: color('color-on-working'),
      mark: color('color-on-working'),
      quiet: color('color-on-working-quiet'),
    };
  }

  return {
    alarm: {
      ground: color('color-on-alarm'),
      ink: color('color-alarm'),
    },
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
 * The title of a block, and under it what belongs to it: what is done now, or the note of what waits.
 */
const headingOf = (frame: Frame, { details, isActive, lead, next, title }: MapBlock): Piece => {
  const { ink, quiet } = colorsOn(frame.look, isActive);

  const name = drawnName(frame, title, {
    color: ink,
    step: isActive ? 'name' : 'body',
  });

  const under = Array.map(Option.toArray(lead), (text) => {
    return drawnDetail(frame, text, ink);
  });

  const notes = Array.map(isActive ? [] : [...details, ...Option.toArray(next)], (text) => {
    return drawnDetail(frame, text, quiet);
  });

  return piled([name, ...under, ...notes]);
};

/**
 * What a block that goes on says of itself beside its title, one line each. The first one brings
 * the distance of a line, which its group does not have.
 */
const factsOf = (frame: Frame, { details, next }: MapBlock): Option.Option<Piece> => {
  const { quiet } = colorsOn(frame.look, true);

  return pipe(
    [...details, ...Option.toArray(next)],
    Array.map((text) => {
      return drawnDetail(frame, text, quiet);
    }),
    Option.liftPredicate(Array.isReadonlyArrayNonEmpty),
    Option.map(piled),
    Option.map(
      withRoom({
        above: -frame.look.size('space-line'),
      }),
    ),
  );
};

/**
 * All that stands on a block that goes on: its groups, all the same distance apart, and its marks last.
 */
const activeContent = (frame: Frame, block: MapBlock): Piece => {
  const { links, status, warning } = block;
  const { size } = frame.look;
  const { alarm, chip, ink, mark } = colorsOn(frame.look, true);

  const groups = Array.getSomes([
    Option.map(status, (text) => {
      return drawnStatus(frame, text, ink);
    }),
    Option.some(headingOf(frame, block)),
    factsOf(frame, block),
    Option.map(warning, (text) => {
      return drawnWarning(frame, text, alarm);
    }),
    drawnMarks(frame, links, {
      ground: chip,
      ink: mark,
    }),
  ]);

  return piled(groups, size('space-part'));
};

/**
 * The marks of a block that waits. They are as wide as all of them in one row, and at most half the block with the
 * distance to its title: once they take a second row, they keep that half.
 */
const marksAside = (frame: Frame, links: readonly MapLink[]): Option.Option<Piece> => {
  const { chip, mark } = colorsOn(frame.look, false);

  const colors = {
    ground: chip,
    ink: mark,
  };

  const most = frame.width / 2 - frame.look.size('space-entry');

  const inOneRow = drawnMarks(
    {
      ...frame,
      width: Number.Number.POSITIVE_INFINITY,
    },
    links,
    colors,
  );

  return Option.flatMap(inOneRow, (row) => {
    if (row.width <= most) {
      return Option.some(row);
    }

    const room = {
      ...frame,
      width: most,
    };

    return Option.map(
      drawnMarks(room, links, colors),
      Struct.assign({
        width: most,
      }),
    );
  });
};

/**
 * The title of a block that waits, with the marks beside the first line of it.
 */
const waitingHeading = (frame: Frame, block: MapBlock): Piece => {
  const { size } = frame.look;

  return Option.match(marksAside(frame, block.links), {
    onNone: () => {
      return headingOf(frame, block);
    },
    onSome: (marks) => {
      return withAside(headingOf(narrower(frame, marks.width + size('space-entry')), block), marks, {
        above: (size('line-body') - size('line-caption') - 2 * size('space-line')) / 2,
        width: frame.width,
      });
    },
  });
};

/**
 * All that stands on a block that waits: as on one that goes on, but its marks stand beside its title.
 */
const waitingContent = (frame: Frame, block: MapBlock): Piece => {
  const { size } = frame.look;
  const { alarm, ink } = colorsOn(frame.look, false);

  const groups = Array.getSomes([
    Option.map(block.status, (text) => {
      return drawnStatus(frame, text, ink);
    }),
    Option.some(waitingHeading(frame, block)),
    Option.map(block.warning, (text) => {
      return drawnWarning(frame, text, alarm);
    }),
  ]);

  return piled(groups, size('space-part'));
};

/**
 * One piece of work.
 */
export const drawnBlock = (frame: Frame, block: MapBlock): Piece => {
  return drawnCard(frame, groundOf(frame.look, block.isActive), (inner) => {
    if (block.isActive) {
      return activeContent(inner, block);
    }

    return waitingContent(inner, block);
  });
};
