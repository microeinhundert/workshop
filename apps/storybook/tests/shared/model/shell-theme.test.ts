import { assert, describe, it } from '@effect/vitest';
import { contrastRatio } from '@microeinhundert/site-look/contrast';
import { Array, Number } from 'effect';

import type { ColorScheme } from '#src/shared/lib/color-scheme.ts';
import { shellTheme } from '#src/shared/model/shell-theme.ts';

/**
 * Both schemes.
 */
const SCHEMES: readonly {
  readonly scheme: ColorScheme;
}[] = [
  {
    scheme: 'light',
  },
  {
    scheme: 'dark',
  },
];

/**
 * The least contrast of any of the first colours on any of the second.
 */
const leastContrast = (colors: readonly string[], grounds: readonly string[]) => {
  return Array.reduce(Array.cartesianWith(colors, grounds, contrastRatio), 21, Number.min);
};

describe('shellTheme', () => {
  it.each(SCHEMES)('has text that can be read on every ground of the $scheme frame', ({ scheme }) => {
    const { appBg, appContentBg, appHoverBg, barBg, barHoverColor, barSelectedColor, barTextColor, booleanBg, booleanSelectedBg, buttonBg, colorSecondary, inputBg, inputTextColor, textColor, textMutedColor } = shellTheme(scheme);
    const least = leastContrast([textColor, textMutedColor, colorSecondary, barTextColor, barHoverColor, barSelectedColor, inputTextColor], [appBg, appContentBg, appHoverBg, barBg, booleanBg, booleanSelectedBg, buttonBg, inputBg]);

    assert.isAtLeast(least, 4.5);
  });

  it.each(SCHEMES)('shows in the $scheme scheme where a field or a button ends, and where the focus is', ({ scheme }) => {
    const { appBg, appContentBg, appHoverBg, buttonBorder, colorSecondary, inputBorder } = shellTheme(scheme);

    assert.isAtLeast(leastContrast([buttonBorder, inputBorder, colorSecondary], [appBg, appContentBg, appHoverBg]), 3);
  });
});
