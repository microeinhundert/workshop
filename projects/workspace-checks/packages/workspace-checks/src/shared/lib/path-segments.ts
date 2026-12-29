import { Array, Function, Match, Option, pipe, String } from 'effect';

/**
 * The segments of a path below the root that a relative path
 * names from a folder, or none when it climbs out of the root.
 */
export const segmentsFrom = (folder: readonly string[], relative: string): Option.Option<readonly string[]> => {
  return pipe(
    relative,
    String.split('/'),
    Array.reduce(Option.some(folder), (current, segment) => {
      return Option.flatMap(current, (segments) => {
        return Match.value(segment).pipe(
          Match.when('..', () => {
            return Array.init(segments);
          }),
          Match.whenOr('.', '', Function.constant(Option.some(segments))),
          Match.orElse(() => {
            return Option.some(Array.append(segments, segment));
          }),
        );
      });
    }),
  );
};
