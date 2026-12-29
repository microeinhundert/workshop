import type { ReactElement } from 'react';

import type { Token } from '#.storybook/token-groups.ts';
import { worthOf } from '#.storybook/token-worth.ts';
import { useMeasured } from '#.storybook/use-measured.ts';

/**
 * Props of {@link Length}.
 */
interface LengthProps {
  readonly token: Token;
}

/**
 * A length that depends on the font it is used with.
 */
const OF_A_FONT = /[\d.]em$/u;

/**
 * How wide an element is, in words.
 */
const widthOf = (element: HTMLElement): string => {
  return `${element.getBoundingClientRect().width.toFixed(1)} px in this window`;
};

/**
 * A length as a bar and in pixels, for this window. What is no length
 * by itself, as a factor or a part of a font's size, has neither.
 */
export const Length = ({ token }: LengthProps): null | ReactElement => {
  const { ref, value } = useMeasured('', widthOf);

  const worth = worthOf(token.name);

  if (OF_A_FONT.test(worth) || !CSS.supports('inline-size', worth)) {
    return null;
  }

  return (
    <>
      <div
        className="sheet-bar"
        ref={ref}
        style={{
          inlineSize: `var(${token.name})`,
        }}
      />
      <p className="sheet-measured">{value}</p>
    </>
  );
};
