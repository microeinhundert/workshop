import { thrownError, thrownText } from '@microeinhundert/effect-kit';
import { Option, pipe, String } from 'effect';

/**
 * What a rejected promise of a library (sharp) says: an error's message, or the value as text (`thrownText`).
 */
export const rejectionReason = (cause: unknown) => {
  return pipe(
    thrownError(cause),
    Option.map(({ message }) => {
      return message;
    }),
    Option.filter(String.isString),
    Option.getOrElse(() => {
      return thrownText(cause);
    }),
  );
};
