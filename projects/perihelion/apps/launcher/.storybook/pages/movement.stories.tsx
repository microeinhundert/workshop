import { Array, Number, Option, pipe, String, Tuple } from 'effect';
import type { ReactElement } from 'react';
import { expect, userEvent } from 'storybook/test';

import { Change, type Movement } from '#.storybook/change.tsx';
import { millisecondsOf } from '#.storybook/milliseconds.ts';
import preview from '#.storybook/preview.ts';
import { Sheet, SheetPart } from '#.storybook/sheet.tsx';
import { OPENING_WINDOW } from '#.storybook/surroundings.tsx';
import { groupsOn, type Token } from '#.storybook/token-groups.ts';
import { TokenList } from '#.storybook/token-list.tsx';
import { worthOf } from '#.storybook/token-worth.ts';

/**
 * Props of what shows one token.
 */
interface MovementTokenProps {
  readonly token: Token;
}

/**
 * A change between a poster and a page.
 */
const JOURNEY: readonly Movement[] = [
  {
    ease: '--ease-soft',
    name: 'The words leave',
    takes: '--time-leave',
  },
  {
    ease: '--ease-lights',
    name: 'The name and the notice travel',
    takes: '--time-travel',
    waits: '--wait-travel',
  },
  {
    ease: '--ease-soft',
    name: 'The next words arrive',
    takes: '--time-arrive',
    waits: '--wait-arrive-after-travel',
  },
];

/**
 * A change between two posters, or two pages.
 */
const EXCHANGE: readonly Movement[] = [
  {
    ease: '--ease-soft',
    name: 'The words leave',
    takes: '--time-leave',
  },
  {
    ease: '--ease-soft',
    name: 'The next words arrive',
    takes: '--time-arrive',
    waits: '--wait-arrive',
  },
];

/**
 * The longest time a bar can show, in milliseconds.
 */
const LONGEST_BAR = 2000;

/**
 * How far something has come over the time it takes, from the lower left to the upper right.
 */
const curveOf = (name: string): string => {
  const points = pipe(
    worthOf(name),
    String.matchAll(/[\d.]+/gu),
    Array.fromIterable,
    Array.map(([point]) => {
      return Option.getOrThrow(Number.parse(point)) * 100;
    }),
  );

  if (!Tuple.isTupleOf(points, 4)) {
    // What `ease-out`, the one curve with a name of its own, stands for.
    return 'M 0 100 C 0 100 58 0 100 0';
  }

  const [startX, startY, endX, endY] = points;

  return `M 0 100 C ${startX} ${100 - startY} ${endX} ${100 - endY} 100 0`;
};

/**
 * A curve of movement.
 */
const Curve = ({ token: { name } }: MovementTokenProps): ReactElement => {
  return (
    <svg aria-hidden className="sheet-curve" viewBox="0 0 100 100">
      <path d={curveOf(name)} vectorEffect="non-scaling-stroke" />
    </svg>
  );
};

/**
 * A time or a wait as a bar, where it is short enough for one.
 */
const Time = ({ token: { name } }: MovementTokenProps): null | ReactElement => {
  const milliseconds = millisecondsOf(name);

  if (milliseconds > LONGEST_BAR) {
    return null;
  }

  return (
    <div
      className="sheet-bar"
      style={{
        inlineSize: `${(milliseconds / LONGEST_BAR) * 100}%`,
      }}
    />
  );
};

/**
 * What shows a token of movement.
 */
const showMovement = (token: Token): ReactElement => {
  if (String.startsWith(token.name, '--ease')) {
    return <Curve token={token} />;
  }

  return <Time token={token} />;
};

/**
 * Everything about movement, read from the stylesheet the app itself uses.
 */
const meta = preview.meta({
  globals: OPENING_WINDOW.globals,
  tags: ['!autodocs'],
  title: 'Foundations/Movement',
});

/**
 * How one screen follows another, and then every time, wait and curve by itself.
 */
export const MovementPage = meta.story({
  name: 'Movement',
  render: () => {
    return (
      <Sheet lead={['What is over goes first, what is next comes last.', 'With reduced motion, nothing travels at all.']} title="Movement">
        <Change explanation="Each bar begins when its part of the screen begins to move, and is as long as that takes." movements={JOURNEY} name="From a poster to a page" />
        <Change explanation="Nothing has to be waited for, so the next words come as the last are nearly gone." movements={EXCHANGE} name="Where the name stays" />
        {Array.map(groupsOn('movement'), ({ explanation, name, tokens }) => {
          return (
            <SheetPart explanation={explanation} key={name} name={name} place="beside">
              <TokenList show={showMovement} tokens={tokens} />
            </SheetPart>
          );
        })}
      </Sheet>
    );
  },
});

MovementPage.test('can be seen again', async ({ canvas, canvasElement }) => {
  const first = canvasElement.querySelector('.sheet-run');

  const again = Array.head(
    canvas.getAllByRole('button', {
      name: 'Move again',
    }),
  );

  await expect(first).toBeInTheDocument();
  await userEvent.click(Option.getOrThrow(again));
  await expect(first).not.toBeInTheDocument();
});
