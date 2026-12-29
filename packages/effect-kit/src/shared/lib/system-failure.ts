// @node-only: reads the errors of the system's own calls, which only Node throws.

import { Function, Option, pipe, PlatformError, Predicate, Struct } from 'effect';

import { LookupTable } from '#src/shared/lib/lookup-table.ts';

/**
 * A call of Node's own that failed, and what it threw.
 */
interface FailedCall {
  readonly cause: unknown;
  readonly description?: string;
  readonly method: string;
  readonly module: string;
  readonly pathOrDescriptor: number | string;
}

/**
 * The tag Effect's own services for Node give an error of the system, by the error's code. Effect keeps its table to
 * itself (`handleErrnoException` of `@effect/platform-node-shared`).
 */
const TAGS = LookupTable.make({
  EACCES: 'PermissionDenied',
  EBUSY: 'Busy',
  EEXIST: 'AlreadyExists',
  EISDIR: 'BadResource',
  ELOOP: 'BadResource',
  ENOENT: 'NotFound',
  ENOTDIR: 'BadResource',
  ENOTEMPTY: 'DirectoryNotEmpty',
  EPERM: 'PermissionDenied',
});

/**
 * A text an error of the system holds under a name; none where it holds none, or is no such error.
 */
const textOf = (cause: unknown, name: 'code' | 'syscall') => {
  return pipe(Option.liftPredicate(cause, Predicate.hasProperty(name)), Option.map(Struct.get(name)), Option.filter(Predicate.isString));
};

/**
 * The tag the code of an error of the system stands for ({@link TAGS}).
 */
const tagOf = (cause: unknown) => {
  return pipe(textOf(cause, 'code'), Option.flatMap(TAGS.lookup), Option.getOrElse(Function.constant<PlatformError.SystemErrorTag>('Unknown')));
};

/**
 * The failure of a call of Node's own that Effect has no service for, as Effect's own services fail: with the tag the
 * code of the error stands for (`EACCES` is `PermissionDenied`), `Unknown` for any other code and for a thrown value
 * without one, and with the call of the system the error names.
 */
export const systemFailure = (call: FailedCall) => {
  return PlatformError.systemError({
    ...call,
    _tag: tagOf(call.cause),
    syscall: Option.getOrUndefined(textOf(call.cause, 'syscall')),
  });
};
