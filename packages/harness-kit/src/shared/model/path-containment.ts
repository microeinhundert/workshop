import { Boolean, Option, type Path, pipe, String } from 'effect';

/**
 * A path relative to the given folder, when it is the folder or lies below it: its relative path is neither absolute
 * (another drive) nor `..` or below a first segment of `..`. A folder whose name merely starts with two dots
 * (`..cache`) lies below it.
 */
export const relativeWithin = (path: Path.Path, file: string, folder: string) => {
  const relative = path.relative(folder, file);

  return Option.liftPredicate(relative, (found) => {
    return !Boolean.some([found === '..', pipe(found, String.startsWith(`..${path.sep}`)), path.isAbsolute(found)]);
  });
};

/**
 * Whether a path is the given folder or lies below it ({@link relativeWithin}).
 */
export const liesWithin = (path: Path.Path, file: string, folder: string) => {
  return Option.isSome(relativeWithin(path, file, folder));
};
