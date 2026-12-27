// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Option, Tuple } from 'effect';

import { INSTALL_PLACEHOLDER } from '#src/features/project-tool/model/project-tool.ts';

/*
 * What the Presets of one tool or of one ecosystem share, so that a formatter and a linter of the same tool take the
 * same files, are skipped without the same files and say the same when they are missing.
 */

/**
 * What to do when a tool installed with the project's Node packages is missing.
 */
export const NODE_PACKAGE_HINT = Option.some(`run ${INSTALL_PLACEHOLDER}; a fresh worktree has no node_modules`);

/**
 * The files Biome reads its configuration from, without any of which its tools are skipped.
 */
export const BIOME_MARKERS = ['biome.json', 'biome.jsonc', '.biome.json', '.biome.jsonc'];

/**
 * The sources of a C, C++ or Objective-C project, each a translation unit of its own.
 */
export const CPP_SOURCE_GLOBS = ['**/*.{c,cc,cpp,cxx,c++,m,mm}'];

/**
 * The headers of a C, C++ or Objective-C project, with the files a header includes for its definitions (`.inl`).
 */
export const CPP_HEADER_GLOBS = ['**/*.{h,hh,hpp,hxx,h++,inl,ipp,tpp}'];

/**
 * The module interfaces of a C++ project.
 */
export const CPP_MODULE_GLOBS = ['**/*.{ccm,cppm,ixx}'];

/**
 * What to do when clang-format is missing.
 */
export const CLANG_FORMAT_HINT = Option.some('install clang-format, such as with `brew install clang-format` or `apt install clang-format`');

/**
 * What to do when clang-tidy is missing. Homebrew has it in `llvm` alone, which it links into no folder of `PATH`.
 */
export const CLANG_TIDY_HINT = Option.some('install clang-tidy, such as with `apt install clang-tidy`, or with `brew install llvm` and its `bin` folder put on PATH');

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
 * The files RuboCop reads a project's configuration from, without any of which its tools are skipped.
 */
export const RUBOCOP_MARKERS = ['.rubocop.yml', '.config/.rubocop.yml', '.config/rubocop/config.yml'];

/**
 * The file Standard reads its configuration from, without which its tools are skipped. Standard needs none, but a
 * project without it cannot be told from one that uses another Ruby tool.
 */
export const STANDARD_MARKERS = ['.standard.yml'];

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
