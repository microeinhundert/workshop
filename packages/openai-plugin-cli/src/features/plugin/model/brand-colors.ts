import { Array, Number, Option, pipe, type Schema, String } from 'effect';

import { type Diagnostic, failure } from '#src/shared/model/diagnostic.ts';
import { fieldOf, matching, readText, type TextRule } from '#src/shared/model/text-field.ts';

/**
 * A brand color field and the background its color is shown on.
 */
interface BrandColor {
  readonly background: string;
  readonly code: string;
  readonly field: string;
}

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
 * The least contrast a brand color must have against its background.
 */
const MIN_CONTRAST = 2;

/**
 * A six-digit hex color.
 */
export const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/u;

/**
 * The brand colors and their backgrounds: the light color on white, the dark one on the dark theme's gray.
 */
const BRAND_COLORS: readonly BrandColor[] = [
  {
    background: '#FFFFFF',
    code: 'plugin_brand_color',
    field: 'brandColor',
  },
  {
    background: '#212121',
    code: 'plugin_brand_color_dark',
    field: 'brandColorDark',
  },
];

/**
 * The linear value of one sRGB channel, from its two hex digits.
 */
const linearChannel = (digits: string) => {
  const value = globalThis.Number.parseInt(digits, 16) / 255;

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

/**
 * The problems of one brand color: its form, then its contrast against its background.
 */
const brandColorDiagnostics = (file: string, object: Schema.JsonObject, color: BrandColor): readonly Diagnostic[] => {
  const rule: TextRule = {
    absent: 'allowed',
    code: color.code,
    file,
    label: `interface.${color.field}`,
    lines: 'one',
    maxLength: 7,
  };

  const reading = readText(rule, fieldOf(object, color.field), matching(HEX_COLOR, 'format', 'must be a six-digit hex color, such as #1ABCFE'));

  return [
    ...reading.diagnostics,
    ...pipe(
      reading.value,
      Option.filter((value) => {
        return contrastRatio(value, color.background) < MIN_CONTRAST;
      }),
      Option.map((value) => {
        return failure(`${color.code}_contrast`, file, `interface.${color.field} ${value} must have at least ${MIN_CONTRAST}:1 contrast against ${color.background}, not ${contrastRatio(value, color.background).toFixed(2)}:1`);
      }),
      Option.toArray,
    ),
  ];
};

/**
 * The problems of the listing's brand colors.
 */
export const brandDiagnostics = (file: string, object: Schema.JsonObject): readonly Diagnostic[] => {
  return Array.flatMap(BRAND_COLORS, (color) => {
    return brandColorDiagnostics(file, object, color);
  });
};
