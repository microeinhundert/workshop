import { Function, Number, Option, pipe } from 'effect';

import { worthOf } from '#.storybook/token-worth.ts';

/**
 * A time as the stylesheet writes it.
 */
const TIME = /^(?<amount>[\d.]+)(?<unit>m?s)$/u;

/**
 * What a token of time is worth for this reader, in milliseconds.
 */
export const millisecondsOf = (name: string): number => {
  const { amount = '0', unit = 's' } = TIME.exec(worthOf(name))?.groups ?? {};
  const parsed = pipe(Number.parse(amount), Option.getOrElse(Function.constant(0)));

  if (unit !== 'ms') {
    return parsed * 1000;
  }

  return parsed;
};
