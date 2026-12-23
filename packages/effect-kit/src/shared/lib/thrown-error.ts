import { flow, Option, Predicate } from 'effect';

/**
 * A thrown value where it is an error, none for any other: `Predicate.isError` for what foreign code threw, which may
 * be anything. That test alone throws for a value that refuses to be looked at, such as a revoked proxy, inside the
 * very handler that was to give a typed failure; here such a value is none.
 */
export const thrownError: (cause: unknown) => Option.Option<Error> = flow(Option.liftThrowable(Option.liftPredicate(Predicate.isError)), Option.flatten);
