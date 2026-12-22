import { Array, Function, Result } from 'effect';

/**
 * Calls the stack surely has no room for.
 */
const BOTTOMLESS = 100_000;

/**
 * How often the calls are halved until the last number that fits is known.
 */
const HALVINGS = 17;

/**
 * Calls a function with the given number of calls below it on the call stack.
 */
export const calledBelow = <Value>(calls: number, run: Function.LazyArg<Value>): Value => {
  if (calls === 0) {
    return run();
  }

  const value = calledBelow(calls - 1, run);

  return value;
};

/**
 * Calls a function at every call on the way down to the end of the call stack, where the engine throws. It measures no
 * depth first, which the engine may change by compiling the calls anew meanwhile.
 */
export const calledToTheEnd = (run: Function.LazyArg<void>): number => {
  run();

  return calledToTheEnd(run) + 1;
};

/**
 * Whether the call stack holds the given number of calls below a function that needs next to nothing of it.
 */
const holds = (calls: number) => {
  return Result.isSuccess(
    Result.try(() => {
      return calledBelow(calls, Function.constTrue);
    }),
  );
};

/**
 * The numbers of calls between which the most the stack holds lies, halved once.
 */
const halved = ([low, high]: readonly [number, number]): readonly [number, number] => {
  const middle = Math.floor((low + high) / 2);

  if (holds(middle)) {
    return [middle, high];
  }

  return [low, middle];
};

/**
 * The most calls the call stack holds from here ({@link calledBelow}), found by halving.
 */
export const deepestCall = () => {
  const whole: readonly [number, number] = [0, BOTTOMLESS];

  return Array.reduce(Array.range(1, HALVINGS), whole, halved)[0];
};
