import { Match, Option } from 'effect';

/**
 * How many slides a key moves the viewer by: one back for the left arrow, one on for the right arrow, and none for
 * any other key, which the viewer leaves to the browser.
 */
export const slideStep = (key: string): Option.Option<number> => {
  return Match.value(key).pipe(
    Match.when('ArrowLeft', () => {
      return Option.some(-1);
    }),
    Match.when('ArrowRight', () => {
      return Option.some(1);
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};
