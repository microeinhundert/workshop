import { Array, Number, Option, pipe, String, Struct } from 'effect';

import type { Shadow } from '#src/features/map/model/look.ts';
import type { Piece } from '#src/features/map/model/piece.ts';

/**
 * A rectangle with round corners.
 */
interface Surface {
  readonly color: string;
  readonly height: number;
  readonly left: number;
  readonly radius: number;
  readonly top: number;
  readonly width: number;
}

/**
 * What lies behind a piece.
 */
export interface Ground {
  readonly color: string;
  /**
   * The line around it.
   */
  readonly edge: Option.Option<string>;
  readonly radius: number;
  readonly shadows: readonly Shadow[];
}

/**
 * A colour, and how much of what is below it shows through.
 */
const COLOR = /^(?<solid>#[\da-f]{6})(?<alpha>[\da-f]{2})$/iu;

/**
 * A length without digits that nobody sees.
 */
const rounded = (length: number): number => {
  return Number.round(length, 2);
};

/**
 * Paints with a colour of the look. Not every program that shows an SVG reads a colour that is partly transparent.
 */
export const paint = (attribute: 'fill' | 'stroke', color: string): string => {
  return pipe(
    color,
    String.match(COLOR),
    Option.flatMapNullishOr((match) => {
      return match.groups;
    }),
    Option.match({
      onNone: () => {
        return `${attribute}="${color}"`;
      },
      onSome: ({ alpha = '', solid = '' }) => {
        return `${attribute}="${solid}" ${attribute}-opacity="${rounded(Number.Number.parseInt(alpha, 16) / 255)}"`;
      },
    }),
  );
};

/**
 * Draws a rectangle.
 */
export const surface = ({ color, height, left, radius, top, width }: Surface, extra = ''): string => {
  return `<rect x="${rounded(left)}" y="${rounded(top)}" width="${rounded(width)}" height="${rounded(height)}" rx="${rounded(radius)}" ${paint('fill', color)}${extra}/>`;
};

/**
 * A rectangle that is larger on every side.
 */
const grown = ({ height, left, radius, top, width, ...rest }: Surface, by: number): Surface => {
  return {
    ...rest,
    height: height + 2 * by,
    left: left - by,
    radius: radius + by,
    top: top - by,
    width: width + 2 * by,
  };
};

/**
 * The name of the filter that blurs a shadow.
 */
const blurName = (blur: number) => {
  return `flow-map-blur-${blur}`;
};

/**
 * The filters that blur some shadows.
 */
export const blursOf = (shadows: readonly Shadow[]): string => {
  return pipe(
    shadows,
    Array.map(Struct.get('blur')),
    Array.dedupe,
    Array.map((blur) => {
      return `<filter id="${blurName(blur)}" x="-1" y="-1" width="3" height="3" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${blur / 2}"/></filter>`;
    }),
    Array.join(''),
  );
};

/**
 * A shadow under a rectangle.
 */
const shadowUnder = (own: Surface, { blur, color, down, spread }: Shadow) => {
  const shadow = grown(
    {
      ...own,
      color,
      top: own.top + down,
    },
    spread,
  );

  return surface(shadow, ` filter="url(#${blurName(blur)})"`);
};

/**
 * A line around a rectangle.
 */
const lineAround = (own: Surface, color: string) => {
  const line = {
    ...own,
    color,
  };

  return surface(grown(line, 1));
};

/**
 * Puts a ground behind a piece, with a line around it and its shadows.
 */
export const onGround = (piece: Piece, { color, edge, radius, shadows }: Ground): Piece => {
  return {
    ...piece,
    draw: (left, top) => {
      const own: Surface = {
        color,
        height: piece.height,
        left,
        radius,
        top,
        width: piece.width,
      };

      const under = Array.map(shadows, (shadow) => {
        return shadowUnder(own, shadow);
      });

      const line = Array.map(Option.toArray(edge), (shade) => {
        return lineAround(own, shade);
      });

      return Array.join([...under, ...line, surface(own), piece.draw(left, top)], '');
    },
  };
};

/**
 * Cuts round corners into a piece.
 */
export const clipped = (piece: Piece, radius: number): Piece => {
  return {
    ...piece,
    draw: (left, top) => {
      const name = `flow-map-clip-${rounded(left)}-${rounded(top)}`;

      const cut = surface({
        color: '#000000',
        height: piece.height,
        left,
        radius,
        top,
        width: piece.width,
      });

      return `<clipPath id="${name}">${cut}</clipPath><g clip-path="url(#${name})">${piece.draw(left, top)}</g>`;
    },
  };
};
