// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Option, Tuple } from 'effect';

import { INSTALL_PLACEHOLDER } from '#src/features/project-tool/model/project-tool.ts';

/**
 * What to do when a tool installed with the project's Node packages is missing.
 */
export const NODE_PACKAGE_HINT = Option.some(`run ${INSTALL_PLACEHOLDER}; a fresh worktree has no node_modules`);

/**
 * The files of a Go project its tools take.
 */
export const GO_GLOBS = ['**/*.go'];

/**
 * The files of a Python project its tools take.
 */
export const PYTHON_GLOBS = ['**/*.py', '**/*.pyi'];

/**
 * What to do when Ruff is missing.
 */
export const RUFF_HINT = Option.some('install Ruff, such as with `uv tool install ruff` or `pipx install ruff`');

/**
 * The files of a Ruby project its tools take.
 */
export const RUBY_GLOBS = ['**/*.rb', '**/*.rake', '**/*.gemspec', '**/Gemfile', '**/Rakefile', '**/config.ru'];

/**
 * Bundler's prefix, which runs a Ruby tool at the version the lockfile pins.
 */
export const BUNDLE_EXEC = Option.some({
  file: 'Gemfile.lock',
  prefix: Tuple.make('bundle', 'exec'),
});

/**
 * What to do when a Ruby tool is missing and no lockfile pins it.
 */
export const rubyHint = (gem: string) => {
  return Option.some(`add ${gem} to the Gemfile and run \`bundle install\`, or \`gem install ${gem}\``);
};
