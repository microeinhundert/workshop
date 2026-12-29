import { pipe, String } from 'effect';

import type { CoveredRelease } from '#src/shared/model/covered-release.ts';

/**
 * The commands of a package manager that add a package to a project.
 */
const INSTALL_VERBS = '(?:npm\\s+(?:install|i|add)|pnpm\\s+(?:add|install|i)|yarn\\s+add|bun\\s+(?:add|install|i))';

/**
 * Every install command that names the package, on one line: the command up to the package (its flags and any other
 * package before it), then the package, then what follows its name (`@` and a version, a range or a dist-tag) where it
 * names one. A longer name that starts with the package's (`@acme/widgets-cli`) is another package.
 */
const installPattern = (name: string) => {
  return new RegExp(`(?<command>${INSTALL_VERBS}(?:[ \\t]+[^\\s\`'"]+)*?[ \\t]+)${RegExp.escape(name)}(?:@[^\\s\`'")\\]]*)?(?![\\w./@-])`, 'gu');
};

/**
 * The text with every install command of the released package naming its version exactly
 * (`npm install --save-dev @acme/widgets@1.4.2`), whatever it named before: none, a range, a dist-tag or another
 * version. The docs show the version they are written for, so a reader installs what the pages describe; a release
 * writes its version in with this, and a test holds the pages to it.
 */
export const pinnedInstalls = (text: string, { package: name, version }: CoveredRelease) => {
  return pipe(text, String.replaceAll(installPattern(name), `$<command>${name}@${version}`));
};
