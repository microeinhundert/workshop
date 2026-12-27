import { Array, Function, Option, pipe, String } from 'effect';

/**
 * Where a module sits: the name of its file without the extension and the name of the directory that holds it.
 */
interface ModulePlace {
  readonly directory: string;
  readonly stem: string;
}

/**
 * The extension of a TypeScript module.
 */
const TYPESCRIPT_EXTENSION = /\.ts$/u;

/**
 * The segments of a file's path, with either separator.
 */
const pathSegments = (filename: string): readonly string[] => {
  return pipe(filename, String.replaceAll('\\', '/'), String.split('/'));
};

/**
 * The file name and the directory of a module, from its path.
 */
export const modulePlace = (filename: string): ModulePlace => {
  const segments = pathSegments(filename);
  const file = pipe(Array.last(segments), Option.getOrElse(Function.constant('')));
  const directory = pipe(Array.get(segments, segments.length - 2), Option.getOrElse(Function.constant('')));

  return {
    directory,
    stem: pipe(file, String.replace(TYPESCRIPT_EXTENSION, '')),
  };
};

/**
 * The directories a module's path passes through, outermost first.
 */
export const moduleDirectories = (filename: string): readonly string[] => {
  return Array.dropRight(pathSegments(filename), 1);
};

/**
 * A kebab-case name in PascalCase: `GroupPageContent` of `group-page-content`.
 */
export const pascalCase = (name: string): string => {
  return pipe(name, String.split('-'), Array.map(String.capitalize), Array.join(''));
};

/**
 * Whether a module is named as a part of what its directory is named for: `group-page-content.ts` in `group-page/`.
 */
export const isPartOfDirectory = (place: ModulePlace): boolean => {
  return pipe(place.stem, String.startsWith(`${place.directory}-`));
};
