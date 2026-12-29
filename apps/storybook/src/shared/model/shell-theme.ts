import { SITE_COLORS, SITE_FONTS, type SiteColors } from '@microeinhundert/site-look';
import { create } from 'storybook/theming/create';

import type { ColorScheme } from '#src/shared/lib/color-scheme.ts';

/**
 * How round the corners of the frame are, in pixels.
 */
const CORNER = 6;

/**
 * The colours of what a reader types into or presses: its edge can be told from the paper.
 */
const controlColors = ({ edge, ink, paper, tint }: SiteColors) => {
  return {
    booleanBg: tint,
    booleanSelectedBg: paper,
    buttonBg: paper,
    buttonBorder: edge,
    inputBg: paper,
    inputBorder: edge,
    inputBorderRadius: CORNER,
    inputTextColor: ink,
  };
};

/**
 * The colours of the frame round the stories: one paper throughout, with hairlines between its parts.
 */
const frameColors = ({ accent, muted, paper, rule, tint }: SiteColors) => {
  return {
    appBg: paper,
    appBorderColor: rule,
    appBorderRadius: CORNER,
    appContentBg: paper,
    appHoverBg: tint,
    appPreviewBg: paper,
    barBg: paper,
    barHoverColor: accent,
    barSelectedColor: accent,
    barTextColor: muted,
  };
};

/**
 * Storybook's theme in the look of the site it is a part of: ink on paper, hairline
 * rules and one accent, so that the parts it shows are what is seen first.
 */
export const shellTheme = (scheme: ColorScheme) => {
  const colors = SITE_COLORS[scheme];

  return create({
    ...frameColors(colors),
    ...controlColors(colors),
    base: scheme,
    colorPrimary: colors.accent,
    colorSecondary: colors.accent,
    fontBase: SITE_FONTS.text,
    fontCode: SITE_FONTS.code,
    textColor: colors.ink,
    textInverseColor: colors.paper,
    textMutedColor: colors.muted,
  });
};
