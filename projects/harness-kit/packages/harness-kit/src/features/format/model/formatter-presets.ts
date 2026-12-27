// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { LookupTable } from '@microeinhundert/effect-kit';
import { Option, Schema, Tuple } from 'effect';

import { FILE_PLACEHOLDER, type Formatter, INSTALL_PLACEHOLDER } from '#src/features/format/model/formatter.ts';

/**
 * The formatters the kit knows by name.
 */
export const FormatterPresetNameSchema = Schema.Literals(['biome', 'gofmt', 'oxfmt', 'prettier', 'rubocop', 'ruff', 'standardrb']);

/**
 * The name of a formatter the kit knows.
 */
export type FormatterPresetName = typeof FormatterPresetNameSchema.Type;

/**
 * The Ruby files Standard and RuboCop take.
 */
const RUBY_GLOBS = ['**/*.rb', '**/*.rake', '**/*.gemspec', '**/Gemfile', '**/Rakefile', '**/config.ru'];

/**
 * Bundler's prefix, which runs a Ruby formatter at the version the lockfile pins.
 */
const BUNDLE_EXEC = Option.some({
  file: 'Gemfile.lock',
  prefix: Tuple.make('bundle', 'exec'),
});

/**
 * What the note says when a formatter installed with the project's Node packages is missing.
 */
const NODE_PACKAGE_HINT = Option.some(`run ${INSTALL_PLACEHOLDER}; a fresh worktree has no node_modules`);

/**
 * What the note says when a Ruby formatter is missing and no lockfile pins it.
 */
const rubyHint = (gem: string) => {
  return Option.some(`add ${gem} to the Gemfile and run \`bundle install\`, or \`gem install ${gem}\``);
};

/**
 * The formatters the kit knows, by name. The program of each Node formatter is the project's own, found in its
 * package manager's module folders, and its hint names that manager's install command.
 */
export const FORMATTER_PRESETS = LookupTable.make<FormatterPresetName, Formatter>({
  biome: {
    globs: ['**/*'],
    missingHint: NODE_PACKAGE_HINT,
    run: ['node_modules/.bin/biome', 'format', '--write', '--files-ignore-unknown=true', '--no-errors-on-unmatched', FILE_PLACEHOLDER],
    whenFile: Option.some('biome.json'),
    wrapIf: Option.none(),
  },
  gofmt: {
    globs: ['**/*.go'],
    missingHint: Option.some('install Go, which brings gofmt'),
    run: ['gofmt', '-w', FILE_PLACEHOLDER],
    whenFile: Option.none(),
    wrapIf: Option.none(),
  },
  oxfmt: {
    globs: ['**/*'],
    missingHint: NODE_PACKAGE_HINT,
    run: ['node_modules/.bin/oxfmt', '--write', '--no-error-on-unmatched-pattern', FILE_PLACEHOLDER],
    whenFile: Option.none(),
    wrapIf: Option.none(),
  },
  prettier: {
    globs: ['**/*'],
    missingHint: NODE_PACKAGE_HINT,
    run: ['node_modules/.bin/prettier', '--write', '--ignore-unknown', '--log-level', 'warn', FILE_PLACEHOLDER],
    whenFile: Option.none(),
    wrapIf: Option.none(),
  },
  rubocop: {
    globs: RUBY_GLOBS,
    missingHint: rubyHint('rubocop'),
    run: ['rubocop', '--autocorrect', FILE_PLACEHOLDER],
    whenFile: Option.some('.rubocop.yml'),
    wrapIf: BUNDLE_EXEC,
  },
  ruff: {
    globs: ['**/*.py', '**/*.pyi'],
    missingHint: Option.some('install Ruff, such as with `uv tool install ruff` or `pipx install ruff`'),
    run: ['ruff', 'format', FILE_PLACEHOLDER],
    whenFile: Option.none(),
    wrapIf: Option.none(),
  },
  standardrb: {
    globs: RUBY_GLOBS,
    missingHint: rubyHint('standard'),
    run: ['standardrb', '--fix', FILE_PLACEHOLDER],
    whenFile: Option.some('.standard.yml'),
    wrapIf: BUNDLE_EXEC,
  },
});
