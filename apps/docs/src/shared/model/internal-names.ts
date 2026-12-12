import { Array, Boolean, pipe, String } from 'effect';

/**
 * A folder of the monorepo at the start of a path: not the end of another name (`my-packages/`), not below another
 * folder (`~/.claude/projects/`, `/var/apps/`; `./packages/` and `../apps/` start one), and followed by something that
 * goes on the path, so the word in a sentence (`the web apps`) is no path.
 */
const MONOREPO_PATH = /(?<![\w-])(?<!(?<!\.)\/)(?<path>(?<folder>projects|packages|apps)\/(?=[\w.@])[\w.@/-]*)/gu;

/**
 * Whether a path a page writes is a real path of this repository, as opposed to an example path (`packages/ui`,
 * `projects/billing/apps/web`): it is, or lies below, or leads to the folder of a workspace (`projects/some-kit` leads
 * to `projects/some-kit/packages/some-kit`).
 */
const isRealPath = (written: string, folders: readonly string[]) => {
  const path = pipe(written, String.replace(/[./-]+$/u, ''));

  return Array.some(folders, (folder) => {
    return Boolean.some([folder === path, pipe(path, String.startsWith(`${folder}/`)), pipe(folder, String.startsWith(`${path}/`))]);
  });
};

/**
 * The paths into a monorepo folder a text writes, each with the folder it starts in, in the order they stand.
 */
const pathsOf = (text: string) => {
  return pipe(
    text,
    String.matchAll(MONOREPO_PATH),
    Array.fromIterable,
    Array.map((match) => {
      return {
        folder: match.groups?.folder ?? '',
        path: match.groups?.path ?? '',
      };
    }),
  );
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
 * package's own name and subpaths are not among), and a real path into the monorepo (`projects/`, `packages/`, `apps/`
 * as a segment, leading to or into a folder of the given workspace folders): an example path that no workspace has
 * (`packages/ui`) is no mention. Each is reported once, naming what it is.
 */
export const internalMentions = (text: string, internalNames: readonly string[], workspaceFolders: readonly string[]): readonly string[] => {
  const packages = Array.filter(internalNames, (name) => {
    return namesPackage(text, name);
  });

  const real = Array.filter(pathsOf(text), ({ path }) => {
    return isRealPath(path, workspaceFolders);
  });

  const paths = Array.dedupe(
    Array.map(real, ({ folder }) => {
      return `${folder}/`;
    }),
  );

  return [
    ...Array.map(packages, (name) => {
      return `the internal package ${name}`;
    }),
    ...Array.map(paths, (folder) => {
      return `the monorepo path ${folder}`;
    }),
  ];
};
