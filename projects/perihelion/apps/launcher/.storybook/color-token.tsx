import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Function, Number, Option, pipe } from 'effect';
import type { ReactElement } from 'react';

import { colorsIn, contrastOn } from '#.storybook/contrast.ts';
import { type Token, wordOf } from '#.storybook/token-groups.ts';
import { worthOf } from '#.storybook/token-worth.ts';

/**
 * What a colour is used as: what it is seen against, and the least contrast that takes.
 */
interface Use {
  readonly against: string;
  readonly least: number;
  readonly says: string;
}

/**
 * Props of what shows one token.
 */
interface TokenProps {
  readonly token: Token;
}

/**
 * Words on the ground.
 */
const WORDS: Use = {
  against: '--color-ground',
  least: 4.5,
  says: 'words on the ground',
};

/**
 * A surface under words in the colour of the ground.
 */
const UNDER_GROUND: Use = {
  against: '--color-ground',
  least: 4.5,
  says: 'a surface under words in the colour of the ground',
};

/**
 * A surface under words in the colour of paper.
 */
const UNDER_PAPER: Use = {
  against: '--color-paper',
  least: 4.5,
  says: 'a surface under words in the colour of paper',
};

/**
 * What is no word and has to be seen.
 */
const SIGN: Use = {
  against: '--color-ground',
  least: 3,
  says: 'a line or an outline that has to be seen',
};

/**
 * What may go unseen without a loss.
 */
const DECORATION: Use = {
  against: '--color-ground',
  least: 1,
  says: 'decoration, which nothing depends on',
};

/**
 * What a colour is used as that nobody has given a use: no contrast is enough for it.
 */
const UNKNOWN: Use = {
  against: '--color-ground',
  least: Infinity,
  says: 'a colour whose use this page does not know',
};

/**
 * What each colour is used as.
 */
const USES = LookupTable.make({
  '--color-ahead': SIGN,
  '--color-frame': SIGN,
  '--color-ground': UNDER_PAPER,
  '--color-ground-hover': UNDER_PAPER,
  '--color-ground-pressed': UNDER_PAPER,
  '--color-outline': SIGN,
  '--color-paper': WORDS,
  '--color-paper-hover': UNDER_GROUND,
  '--color-paper-pressed': UNDER_GROUND,
  '--color-quiet': WORDS,
  '--color-rule': DECORATION,
  '--color-underline': DECORATION,
  '--color-unlit': DECORATION,
  '--color-warning': WORDS,
  '--colors-light': WORDS,
});

/**
 * The least contrast of a colour, or of any of several, with what it is seen against.
 */
const contrastOf = (name: string, against: string): number => {
  const ground = Array.headNonEmpty(colorsIn(worthOf(against)));

  return pipe(
    colorsIn(worthOf(name)),
    Array.map((color) => {
      return contrastOn(color, ground);
    }),
    Number.ReducerMin.combineAll,
  );
};

/**
 * How a least contrast is said, where there is one.
 */
const needOf = (least: number): string => {
  if (least > 1) {
    return `, needs ${least}`;
  }

  return '';
};

/**
 * The contrast of a colour and what it needs. A colour without a known use fails the test of its page.
 */
const Contrast = ({ token: { name } }: TokenProps): ReactElement => {
  const { against, least, says } = Option.getOrElse(USES.lookup(name), Function.constant(UNKNOWN));
  const contrast = contrastOf(name, against);

  return (
    <p className="sheet-measured" data-holds={contrast >= least}>
      {`${contrast.toFixed(1)} : 1${needOf(least)}. For ${says}.`}
    </p>
  );
};

/**
 * One colour as a surface, and its contrast.
 */
const Swatch = ({ token }: TokenProps): ReactElement => {
  return (
    <>
      <div
        className="sheet-swatch"
        style={{
          background: `var(${token.name})`,
        }}
      />
      <Contrast token={token} />
    </>
  );
};

/**
 * Colours that go over into each other, and the least contrast of any of them.
 */
const Light = ({ token }: TokenProps): ReactElement => {
  return (
    <>
      <div className="sheet-swatch sheet-light" />
      <Contrast token={token} />
    </>
  );
};

/**
 * The tokens that say how much is left, and not how much is covered.
 */
const REMAINDERS = ['--dim-busy', '--dim-outdated'];

/**
 * How much of the ground lies over something, or how much is left
 * of it: the light as it is on the left, and dimmed on the right.
 */
const Dimming = ({ token: { name } }: TokenProps): ReactElement => {
  return (
    <div className="sheet-swatch sheet-light">
      <div
        className="sheet-dim"
        style={{
          opacity: Array.contains(REMAINDERS, name) ? `calc(1 - var(${name}))` : `var(${name})`,
        }}
      />
    </div>
  );
};

/**
 * What shows a colour, by the first word of its name.
 */
const SHOWN = LookupTable.make({
  color: Swatch,
  colors: Light,
  dim: Dimming,
});

/**
 * A token of colour as what it is: a surface, a light, or a dimming.
 */
export const ColorToken = ({ token }: TokenProps): ReactElement => {
  const Shown = Option.getOrElse(SHOWN.lookup(wordOf(token)), Function.constant(Swatch));

  return <Shown token={token} />;
};
