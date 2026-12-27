import { thrownError } from '@microeinhundert/effect-kit';
import { flow, Function, Option } from 'effect';

/**
 * What a log may say of something the voice threw: the name of the error alone, since its message may hold what was to
 * be said, and with it the artist's name.
 */
export const thrownName: (cause: unknown) => string = flow(
  thrownError,
  Option.match({
    onNone: Function.constant('something that is no error'),
    onSome: ({ name }) => {
      return name;
    },
  }),
);
