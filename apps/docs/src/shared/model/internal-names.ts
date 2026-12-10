import { Array, pipe, String } from 'effect';

/**
 * A folder of the monorepo at the start of a path: not the end of another name (`my-packages/`), not below another
 * folder (`~/.claude/projects/`, `/var/apps/`; `./packages/` and `../apps/` start one), and followed by something that
 * goes on the path, so the word in a sentence (`the web apps`) is no path.
 */
const MONOREPO_PATH = /(?<![\w-])(?<!(?<!\.)\/)(?<folder>projects|packages|apps)\/(?=[\w.@])/gu;

/**
 * The matches of a pattern in a text, in the order they stand and each once.
 */
const distinctMatches = (text: string, pattern: RegExp, name: (match: RegExpMatchArray) => string) => {
  return pipe(text, String.matchAll(pattern), Array.fromIterable, Array.map(name), Array.dedupe);
};

/**
 * Whether a page names the package, as a whole name: its subpaths count, a name that only starts like it
 * (`…-extras`) is another package.
 */
const namesPackage = (text: string, name: string) => {
  return new RegExp(`(?<![\\w@/-])${RegExp.escape(name)}(?![\\w-])`, 'u').test(text);
};

/**
 * What a page of a docs site names that a reader who installs the published package has no use for: a package of the
 * monorepo other than the published one (given by its internal names, a whole workspace name each, which the published
 * package's own name and subpaths are not among), and a path into the monorepo (`projects/`, `packages/`, `apps/` as a
 * segment). Each is reported once, naming what it is.
 */
export const internalMentions = (text: string, internalNames: readonly string[]): readonly string[] => {
  const packages = Array.filter(internalNames, (name) => {
    return namesPackage(text, name);
  });

  const paths = distinctMatches(text, MONOREPO_PATH, (match) => {
    return `${match.groups?.folder ?? ''}/`;
  });

  return [
    ...Array.map(packages, (name) => {
      return `the internal package ${name}`;
    }),
    ...Array.map(paths, (folder) => {
      return `the monorepo path ${folder}`;
    }),
  ];
};
