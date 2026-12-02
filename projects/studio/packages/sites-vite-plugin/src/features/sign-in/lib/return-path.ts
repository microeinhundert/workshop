import { Function, Option, pipe, Result, String } from 'effect';
import { Url } from 'effect/http';

import { isAuthPath } from '#src/features/sign-in/model/auth-routes.ts';

/**
 * Origin a return path is resolved against; any path that leaves it is rejected.
 */
const LOCAL_ORIGIN = 'http://localhost';

/**
 * Where a redirect lands when the requested return path is missing or unsafe.
 */
const HOME = '/';

/**
 * Whether a value is a path on this origin rather than a protocol-relative or absolute URL.
 */
const isOriginPath = (value: string) => {
  return pipe(value, String.startsWith('/')) && !pipe(value, String.startsWith('//'));
};

/**
 * The path, query and fragment a sign-in redirect returns to: the requested `return_to` when it stays on this origin
 * and names no sign-in path, the home page otherwise.
 */
export const returnPath = (requested: Option.Option<string>) => {
  return Option.filter(requested, isOriginPath).pipe(
    Option.flatMap((value) => {
      return Result.getSuccess(Url.fromString(value, LOCAL_ORIGIN));
    }),
    Option.filter((url) => {
      return url.origin === LOCAL_ORIGIN && !isAuthPath(url.pathname);
    }),
    Option.match({
      onNone: Function.constant(HOME),
      onSome: (url) => {
        return pipe(url.pathname, String.concat(url.search), String.concat(url.hash));
      },
    }),
  );
};
