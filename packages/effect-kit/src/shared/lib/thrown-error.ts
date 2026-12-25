import { flow, Option, pipe, Predicate, String } from 'effect';

/**
 * What an error says of itself: its name and its message, read once, so that whoever holds them reads no property of
 * the error, whose getter may throw.
 */
interface ThrownError {
  readonly message: string;
  readonly name: string;
}

/**
 * The name and message of an error, whatever they hold; none for a value that is no error. Throws where a look at the
 * value does.
 */
const readError = (cause: unknown) => {
  return pipe(
    cause,
    Option.liftPredicate(Predicate.isError),
    Option.map(({ message, name }) => {
      return {
        message,
        name,
      };
    }),
  );
};

/**
 * What a thrown value says of itself where it is an error, none for any other: `Predicate.isError` for what foreign
 * code threw, which may be anything. That test throws for a value that refuses to be looked at, such as a revoked
 * proxy, inside the very handler that was to give a typed failure, and so does a read of an error whose getter throws;
 * here both are none, as is an error whose name or message is no text.
 */
export const thrownError: (cause: unknown) => Option.Option<ThrownError> = flow(
  Option.liftThrowable(readError),
  Option.flatten,
  Option.filter(({ message, name }) => {
    return String.isString(message) && String.isString(name);
  }),
);
