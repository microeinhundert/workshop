import { Number } from 'effect';

/**
 * A figure as the reports print it, to a tenth.
 */
export const printed = (figure: number) => {
  return Number.round(figure, 1);
};

/**
 * Seconds as the milliseconds the reports print.
 */
export const milliseconds = (seconds: number) => {
  return printed(seconds * 1000);
};
