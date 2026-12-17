import { Array, pipe, Predicate, String } from 'effect';

/**
 * A page `checkPages` checks: its path, relative to the tested URL, and the name of its test and its screenshot (taken
 * from the path where it is left out).
 */
export interface CheckedPage {
  readonly name?: string;
  readonly path: string;
}

/**
 * What separates the words of a name taken from a path: anything but a letter or a digit.
 */
const SEPARATORS = /[^\da-z]+/gu;

/**
 * The name a path gives a page: its words, lower case, joined by hyphens, without its query and fragment (`/blog/My
 * Post?page=2` → `blog-my-post`), and `home` for the root.
 */
export const pageName = (path: string) => {
  const words = pipe(path, String.split(/[?#]/u), Array.headNonEmpty, String.toLowerCase, String.replaceAll(SEPARATORS, '-'), String.split('-'), Array.filter(String.isNonEmpty));

  if (Array.isReadonlyArrayEmpty(words)) {
    return 'home';
  }

  return Array.join(words, '-');
};

/**
 * A page given as a path or as a path with its name, with its name.
 */
export const checkedPage = (page: CheckedPage | string): Required<CheckedPage> => {
  if (Predicate.isString(page)) {
    return {
      name: pageName(page),
      path: page,
    };
  }

  return {
    name: page.name ?? pageName(page.path),
    path: page.path,
  };
};
