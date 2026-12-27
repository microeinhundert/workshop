import { Array, Option, pipe, type Schema } from 'effect';

import { contrastRatio, HEX_COLOR } from '#src/shared/model/color-contrast.ts';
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
 * The least contrast a brand color must have against its background.
 */
const MIN_CONTRAST = 2;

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
