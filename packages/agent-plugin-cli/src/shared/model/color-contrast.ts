import { Array, Number, String } from 'effect';

/**
 * One sRGB channel of a hex color: where its two digits start and its weight in the luminance.
 */
interface Channel {
  readonly start: number;
  readonly weight: number;
}

/**
 * The red, green and blue channels.
 */
const CHANNELS: readonly Channel[] = [
  {
    start: 1,
    weight: 0.2126,
  },
  {
    start: 3,
    weight: 0.7152,
  },
  {
    start: 5,
    weight: 0.0722,
  },
];

/**
 * A six-digit hex color.
 */
export const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/u;

/**
 * The linear value of one sRGB channel, from its two hex digits.
 */
const linearChannel = (digits: string) => {
  const value = Number.Number.parseInt(digits, 16) / 255;

  if (value <= 0.04045) {
    return value / 12.92;
  }

  return ((value + 0.055) / 1.055) ** 2.4;
};

/**
 * The relative luminance of a six-digit hex color, as WCAG defines it.
 */
const luminanceOf = (color: string) => {
  return Number.sumAll(
    Array.map(CHANNELS, (channel) => {
      return channel.weight * linearChannel(String.slice(color, channel.start, channel.start + 2));
    }),
  );
};

/**
 * The WCAG contrast ratio of two six-digit hex colors, from 1 to 21.
 */
export const contrastRatio = (first: string, second: string) => {
  const lighter = Number.max(luminanceOf(first), luminanceOf(second));
  const darker = Number.min(luminanceOf(first), luminanceOf(second));

  return (lighter + 0.05) / (darker + 0.05);
};
