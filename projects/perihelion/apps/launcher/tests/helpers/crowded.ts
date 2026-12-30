import { Array, Effect, Number, Option } from 'effect';
import type { Page } from 'playwright';

import { type BoxInPage, framesInPage, nameInPage, scrollInPage, textsInPage } from '#tests/helpers/in-electron.ts';

/**
 * Something in the window that needs room: a text, a button with a frame, or the name.
 */
interface Box extends Pick<BoxInPage, 'block' | 'bottom' | 'group' | 'left' | 'right' | 'text' | 'top'> {
  readonly kind: 'name' | 'read';
}

/**
 * A window, as large as its page is.
 */
interface WindowSize {
  readonly height: number;
  readonly width: number;
}

/**
 * How large the letters of the typeface are, in parts of their size: how far its line reaches over the letters' feet,
 * a small letter with a stem, a capital, and what hangs below the line.
 */
const FACE = {
  ascent: 0.928,
  capital: 0.711,
  hang: 0.213,
  stem: 0.751,
};

/**
 * What a screen is made of. The lines of one text have the distance its type gives
 * them, and what is in one group belongs together, nearer than what is in two.
 */
const PARTS = {
  blocks: '.poster-title, .status, .button, .notice, .lead, .fact, .note, .title, .facts-caption',
  groups: '.header-state, .header-link, .notice, .page-title, .page-lead, .page-facts, .page-foot, .poster-words, .poster-alert, .poster-title, .poster-actions',
};

/**
 * How near a text or a button may come to the edge of the window, in pixels.
 */
const LEAST_MARGIN = 25;

/**
 * The least distance in a window this high, from what the smallest one needs
 * and what the normal one does: in step with the window where it is higher.
 */
const leastAt = ({ height }: WindowSize, smallest: number, normal: number): number => {
  if (height > 720) {
    return (normal * height) / 720;
  }

  return smallest + ((normal - smallest) * (height - 600)) / 120;
};

/**
 * The ink of a line of text, whose box reaches above and below it. The browser puts the feet of the letters a whole
 * number of pixels below the top of that box and rounds its height on its own, so neither tells the size.
 */
const inkOf = ({ isUpper, size, ...line }: BoxInPage): Box => {
  const foot = line.top + Number.round(FACE.ascent * size, 0);
  const isSmall = !isUpper && /[a-z]/u.test(line.text);

  return {
    ...line,
    bottom: isSmall ? foot + FACE.hang * size : foot,
    kind: 'read',
    top: foot - (isSmall ? FACE.stem : FACE.capital) * size,
  };
};

/**
 * How near two things that are read may come one below the other: less where they are of one group.
 */
const leastRead = (size: WindowSize, one: Box, other: Box): number => {
  if (one.group !== other.group) {
    return leastAt(size, 24, 32);
  }

  return leastAt(size, 12, 16);
};

/**
 * How near two things may come one below the other, of which the second may be the name.
 */
const leastStacked = (size: WindowSize, one: Box, other: Box): number => {
  if (other.kind !== 'name') {
    return leastRead(size, one, other);
  }

  return leastAt(size, 32, 48);
};

/**
 * How near two things may stand beside each other: less where they are of one group.
 */
const leastBeside = (one: Box, other: Box): number => {
  if (one.group !== other.group) {
    return 24;
  }

  return 14;
};

/**
 * What to say of two things that stand too near, none where there
 * is room, or where they are neither beside nor above each other.
 */
const nearness = (size: WindowSize, one: Box, other: Box): Option.Option<string> => {
  const beside = Number.max(other.left - one.right, one.left - other.right);
  const stacked = Number.max(other.top - one.bottom, one.top - other.bottom);

  if (one.block === other.block || Number.min(beside, stacked) >= 0) {
    return Option.none();
  }

  const isStacked = beside < 0;
  const free = isStacked ? stacked : beside;
  const least = isStacked ? leastStacked(size, one, other) : leastBeside(one, other);

  return Option.as(Option.liftPredicate(free, Number.isLessThan(least)), `"${one.text}" is ${free.toFixed(1)} from "${other.text}", which needs ${least.toFixed(1)}`);
};

/**
 * What to say of something that stands too near to the edge of the window, or out of it.
 */
const outside = ({ height, width }: WindowSize, { bottom, left, right, text, top }: Box): Option.Option<string> => {
  const free = Number.ReducerMin.combineAll([left, width - right, height - bottom, top + LEAST_MARGIN]);

  return Option.as(Option.liftPredicate(free, Number.isLessThan(LEAST_MARGIN)), `"${text}" is ${free.toFixed(1)} from the edge of the window`);
};

/**
 * A frame, which is as large as it is measured.
 */
const boxOf = ({ size: _size, ...frame }: BoxInPage, kind: Box['kind']): Box => {
  return {
    ...frame,
    kind,
  };
};

/**
 * Everything that is read. The words in a frame have the room it keeps for them, and count as the frame.
 */
const readBoxes = (texts: readonly BoxInPage[], frames: readonly BoxInPage[]): readonly Box[] => {
  const unframed = Array.filter(texts, ({ block }) => {
    return !Array.some(frames, (frame) => {
      return frame.block === block;
    });
  });

  return Array.appendAll(
    Array.map(unframed, inkOf),
    Array.map(frames, (frame) => {
      return boxOf(frame, 'read');
    }),
  );
};

/**
 * What to say of everything that stands too near to something else or to the edge of the window, each pair once.
 */
const tooNear = (size: WindowSize, read: readonly Box[], name: readonly Box[]): readonly string[] => {
  return Array.flatMap(read, (one, index) => {
    const others = Array.appendAll(Array.drop(read, index + 1), name);

    const near = Array.map(others, (other) => {
      return nearness(size, one, other);
    });

    return Array.getSomes([outside(size, one), ...near]);
  });
};

/**
 * What of the window has too little room round it, each with how much it has: the ink of every text and the frame of
 * every button, measured to everything beside, above and below it, and to the edges of the window. What is in one group
 * may be nearer than two groups are, and nothing that is read comes near the name, which is as wide as its column.
 */
export const crowdedOn = Effect.fnUntraced(function* (page: Page, [width, height]: readonly [number, number]) {
  const [texts, frames, names, ...whole] = yield* Effect.promise(() => {
    return Promise.all([
      page.evaluate(textsInPage, PARTS),
      page.evaluate(framesInPage, {
        ...PARTS,
        frames: '.window .button:not([data-look="quiet"])',
      }),
      page.evaluate(framesInPage, {
        ...PARTS,
        frames: '.name, .timeline',
      }),
      page.evaluate(nameInPage),
      page.evaluate(scrollInPage),
    ]);
  });

  const size = {
    height,
    width,
  };

  const read = readBoxes(texts, frames);

  const name = Array.map(names, (frame) => {
    return boxOf(frame, 'name');
  });

  return [...tooNear(size, read, name), ...Array.flatten(whole)];
});
