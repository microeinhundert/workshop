import { Array, Function, Option, pipe, String } from 'effect';

/**
 * What `--state` of `verify` names: a capture state's folder, and, after a slash, one page or interaction of it.
 */
export interface StateSelection {
  readonly folder: string;
  readonly page: Option.Option<string>;
}

/**
 * Reads `<folder>` or `<folder>/<state>`.
 */
export const parseSelection = (value: string): StateSelection => {
  const parts = String.split(value, '/');

  return {
    folder: Array.headNonEmpty(parts),
    page: pipe(parts, Array.tailNonEmpty, Array.join('/'), Option.liftPredicate(String.isNonEmpty)),
  };
};

/**
 * The pages to capture in a folder, when every selection of that folder names one; none when the whole folder is meant.
 */
export const selectedPages = (selections: readonly StateSelection[], folder: string): Option.Option<readonly string[]> => {
  const ofFolder = Array.filter(selections, (selection) => {
    return selection.folder === folder;
  });

  const pages = Array.getSomes(
    Array.map(ofFolder, (selection) => {
      return selection.page;
    }),
  );

  if (Array.isReadonlyArrayEmpty(pages) || pages.length < ofFolder.length) {
    return Option.none();
  }

  return Option.some(pages);
};

/**
 * Whether a capture spec records the page: every page when none are named, else the named ones.
 */
export const isSelectedPage = (pages: Option.Option<readonly string[]>, name: string): boolean => {
  return Option.match(pages, {
    onNone: Function.constTrue,
    onSome: (named) => {
      return Array.contains(named, name);
    },
  });
};
