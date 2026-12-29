import { Array, Boolean, Function, Number, Option, pipe, String } from 'effect';

import type { DrawnRing, FocusedStop, ScreenBox } from '#tests/helpers/in-page-focus.ts';

/**
 * The least width of the ring, in CSS pixels (WCAG 2.2, Focus Appearance).
 */
const LEAST_WIDTH = 2;

/**
 * The least contrast of the ring against what is behind it (WCAG 2.2, Non-text Contrast).
 */
const LEAST_CONTRAST = 3;

/**
 * How far past the edge of a box that clips the ring may seem
 * to reach, in CSS pixels: layout rounds to fractions of one.
 */
const SUBPIXEL = 0.5;

/**
 * How much of a colour's luminance its red, its green and its blue make, as WCAG defines it.
 */
const CHANNEL_WEIGHTS: readonly number[] = [0.2126, 0.7152, 0.0722];

/**
 * The light a channel of 0 to 255 stands for, as a share of the most it gives.
 */
const channelLight = (channel: number) => {
  const share = channel / 255;

  if (share <= 0.04045) {
    return share / 12.92;
  }

  return ((share + 0.055) / 1.055) ** 2.4;
};

/**
 * The relative luminance of a colour, as WCAG defines it.
 */
const luminance = (color: readonly number[]) => {
  return Number.sumAll(
    Array.zipWith(color, CHANNEL_WEIGHTS, (channel, weight) => {
      return channelLight(channel) * weight;
    }),
  );
};

/**
 * The contrast of two colours, as WCAG defines it: from 1, no difference, to 21.
 */
const contrast = (first: readonly number[], second: readonly number[]) => {
  const one = luminance(first);
  const other = luminance(second);

  return (Number.max(one, other) + 0.05) / (Number.min(one, other) + 0.05);
};

/**
 * A number cut to two decimal places, so that a contrast below a limit never reads as the limit.
 */
const floored = (value: number) => {
  return Math.floor(value * 100) / 100;
};

/**
 * A colour as CSS computes it.
 */
const colorText = (color: readonly number[]) => {
  return `rgb(${Array.join(Array.map(color, String.String), ', ')})`;
};

/**
 * The inner edge of the ring round an element.
 */
export const innerEdge = ({ box, offset }: DrawnRing): ScreenBox => {
  return {
    bottom: box.bottom + offset,
    left: box.left - offset,
    right: box.right + offset,
    top: box.top - offset,
  };
};

/**
 * Whether the ring reaches past a box that clips it.
 */
const isCutBy = (ring: DrawnRing) => {
  const inner = innerEdge(ring);
  const reach = ring.width - SUBPIXEL;

  return (clip: ScreenBox) => {
    return Boolean.some([inner.top - reach < clip.top, inner.left - reach < clip.left, inner.bottom + reach > clip.bottom, inner.right + reach > clip.right]);
  };
};

/**
 * What is wrong with the ring that marks the element with the focus, held to the site's one
 * focus style: a solid outline in the ring's colour, round at its corners, with no other
 * ring beside it, that stands out against what is behind it and that no box cuts off.
 */
export const ringProblems = ({ behind, clips, ring }: FocusedStop): readonly string[] => {
  if (ring.style === 'none' || ring.width === 0) {
    return ['it has no outline'];
  }

  const least = contrast(ring.color, behind);

  const checks: readonly (readonly [boolean, string])[] = [
    [ring.style !== 'solid' || ring.width < LEAST_WIDTH, `its outline is ${ring.style} and ${ring.width} px wide`],
    [colorText(ring.color) !== colorText(ring.expectedColor), `its outline is ${colorText(ring.color)}, not the project's ${colorText(ring.expectedColor)}`],
    [ring.radius === 0 || ring.radius + ring.offset <= 0, 'its outline has square corners'],
    [pipe(ring.shadow, String.includes(colorText(ring.expectedColor))), 'its shadow draws a second ring'],
    [least < LEAST_CONTRAST, `its outline has ${floored(least).toFixed(2)}:1 against what is behind it`],
    [Array.some(clips, isCutBy(ring)), 'its outline is cut off by a box around it'],
  ];

  return pipe(
    checks,
    Array.flatMap(([isWrong, problem]) => {
      return Option.toArray(Option.liftPredicate(problem, Function.constant(isWrong)));
    }),
  );
};
