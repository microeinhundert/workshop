import { Array, Function, Number, Option, pipe, Struct } from 'effect';

import type { Frame } from '#src/features/map/lib/frame.ts';
import type { TextStyle, TextWeight } from '#src/features/map/lib/typesetter.ts';
import { brokenLines, withoutLoneWord } from '#src/features/map/model/broken-lines.ts';
import type { Look } from '#src/features/map/model/look.ts';
import { largestOf, type Piece, withRoom } from '#src/features/map/model/piece.ts';
import { paint } from '#src/features/map/model/shapes.ts';

/**
 * How a text looks on the map.
 */
interface TextLook {
  readonly color: string;
  /**
   * The token of its spacing, where its letters stand closer than usual.
   */
  readonly spacing?: 'spacing-name' | 'spacing-title';
  /**
   * The name of its step in the tokens of the type scale.
   */
  readonly step: 'body' | 'caption' | 'detail' | 'name' | 'title';
  readonly weight: TextWeight;
}

/**
 * The style that a look asks for.
 */
const styleOf = ({ size }: Look, { spacing, step, weight }: TextLook): TextStyle => {
  return {
    size: size(`text-${step}`),
    spacing: Option.match(Option.fromUndefinedOr(spacing), {
      onNone: Function.constant(0),
      onSome: size,
    }),
    weight,
  };
};

/**
 * Lines of one text, one under another.
 */
const drawnLines = ({ look, typesetter }: Frame, lines: readonly string[], textLook: TextLook): Piece => {
  const style = styleOf(look, textLook);
  const lineHeight = look.size(`line-${textLook.step}`);
  const baseline = typesetter.baselineIn(lineHeight, style.size);

  return {
    draw: (left, top) => {
      const outlines = Array.map(lines, (line, index) => {
        return typesetter.outline(line, style, {
          baseline: top + index * lineHeight + baseline,
          left,
        });
      });

      return `<path ${paint('fill', textLook.color)} d="${Array.join(outlines, '')}"/>`;
    },
    height: lines.length * lineHeight,
    width: largestOf(
      Array.map(lines, (line) => {
        return typesetter.widthOf(line, style);
      }),
    ),
  };
};

/**
 * The lines of a text in the room it has.
 */
const linesIn = ({ look, typesetter, width }: Frame, text: string, textLook: TextLook) => {
  const style = styleOf(look, textLook);

  return brokenLines(text, (line) => {
    return typesetter.widthOf(line, style) <= width;
  });
};

/**
 * A text, broken into lines where it is wider than its room.
 */
export const drawnText = (frame: Frame, text: string, look: TextLook): Piece => {
  return drawnLines(frame, linesIn(frame, text, look), look);
};

/**
 * The name of a block or of what hangs on one.
 */
export const drawnName = (frame: Frame, name: string, { color, step }: Pick<TextLook, 'color' | 'step'>): Piece => {
  return drawnText(frame, name, {
    color,
    spacing: 'spacing-name',
    step,
    weight: 600,
  });
};

/**
 * A sentence that explains, a bit below what is over it. It is no wider
 * than a reader can follow, and leaves no word alone on its last line.
 */
export const drawnDetail = (frame: Frame, text: string, color: string): Piece => {
  const { size } = frame.look;

  const look: TextLook = {
    color,
    step: 'detail',
    weight: 400,
  };

  const readable = Struct.evolve(frame, {
    width: (width) => {
      return Number.min(width, size('text-width') * frame.typesetter.widthOf('0', styleOf(frame.look, look)));
    },
  });

  return pipe(linesIn(readable, text, look), withoutLoneWord, (lines) => {
    return withRoom(drawnLines(frame, lines, look), {
      above: size('space-line'),
    });
  });
};
