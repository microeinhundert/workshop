import { Array, Option, pipe, String } from 'effect';
import type { Font } from 'fontkit';

/**
 * The strengths of letters that a map has.
 */
export type TextWeight = 400 | 500 | 600 | 700;

/**
 * How a text is set.
 */
export interface TextStyle {
  readonly size: number;
  /**
   * What is added between two letters, as a share of the size.
   */
  readonly spacing: number;
  readonly weight: TextWeight;
}

/**
 * Where a line of text begins.
 */
interface Start {
  readonly baseline: number;
  readonly left: number;
}

/**
 * Knows how wide a text runs, and draws it as outlines, so that it looks the same where the typeface is missing.
 */
export interface Typesetter {
  /**
   * How far under the upper edge of a line its letters stand.
   */
  readonly baselineIn: (lineHeight: number, size: number) => number;
  /**
   * The letters of a text that the typeface does not have.
   */
  readonly missingIn: (text: string) => readonly string[];
  /**
   * The outlines of a text, as the data of an SVG path.
   */
  readonly outline: (text: string, style: TextStyle, start: Start) => string;
  readonly widthOf: (text: string, style: TextStyle) => number;
}

/**
 * How high a line of letters reaches over and under its baseline, in whole pixels as a browser counts them.
 */
const reachOf = ({ ascent, descent, unitsPerEm }: Font, size: number) => {
  return {
    over: Math.round((ascent / unitsPerEm) * size),
    under: Math.round((-descent / unitsPerEm) * size),
  };
};

/**
 * The letters of a text with their places, in the units of the font. Letters that are spaced are not joined.
 */
const lettersOf = (font: Font, text: string, { spacing, weight }: TextStyle) => {
  return font
    .getVariation({
      wght: weight,
    })
    .layout(text, {
      liga: spacing === 0,
    });
};

/**
 * The outlines of a text in a font.
 */
const outlineIn = (font: Font, text: string, style: TextStyle) => {
  const scale = style.size / font.unitsPerEm;
  const { glyphs, positions } = lettersOf(font, text, style);

  return ({ baseline, left }: Start) => {
    const [, paths] = Array.mapAccum(Array.zip(glyphs, positions), left, (start, [glyph, { xAdvance, xOffset, yOffset }]) => {
      const path = glyph.path.scale(scale, -scale).translate(start + xOffset * scale, baseline - yOffset * scale);

      return [start + xAdvance * scale + style.spacing * style.size, path.toSVG()];
    });

    return Array.join(paths, '');
  };
};

/**
 * Sets text in a font.
 */
export const typesetterFor = (font: Font): Typesetter => {
  return {
    baselineIn: (lineHeight, size) => {
      const { over, under } = reachOf(font, size);

      return (lineHeight - over - under) / 2 + over;
    },
    missingIn: (text) => {
      return pipe(
        Array.fromIterable(text),
        Array.dedupe,
        Array.filter((letter) => {
          return !pipe(letter, String.codePointAt(0), Option.exists(font.hasGlyphForCodePoint.bind(font)));
        }),
      );
    },
    outline: (text, style, start) => {
      return outlineIn(font, text, style)(start);
    },
    widthOf: (text, style) => {
      const { advanceWidth, glyphs } = lettersOf(font, text, style);

      return (advanceWidth / font.unitsPerEm + glyphs.length * style.spacing) * style.size;
    },
  };
};
