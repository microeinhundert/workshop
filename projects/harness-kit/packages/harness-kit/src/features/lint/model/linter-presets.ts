// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { LookupTable } from '@microeinhundert/effect-kit';
import { Option, Schema } from 'effect';

import { FILES_PLACEHOLDER, type Linter } from '#src/features/lint/model/linter.ts';
import {
  BIOME_MARKERS,
  BUNDLE_EXEC,
  CLANG_TIDY_HINT,
  CPP_HEADER_GLOBS,
  CPP_MODULE_GLOBS,
  CPP_SOURCE_GLOBS,
  GO_GLOBS,
  NODE_PACKAGE_HINT,
  PYTHON_GLOBS,
  RUBOCOP_MARKERS,
  RUBY_GLOBS,
  rubyHint,
  RUFF_HINT,
  STANDARD_MARKERS,
} from '#src/features/project-tool/model/tool-ecosystems.ts';

/**
 * The linters the kit knows by name.
 */
export const LinterPresetNameSchema = Schema.Literals(['biome', 'clang-tidy', 'eslint', 'go-vet', 'oxlint', 'rubocop', 'ruff', 'standardrb', 'tsc']);

/**
 * The name of a linter the kit knows.
 */
export type LinterPresetName = typeof LinterPresetNameSchema.Type;

/**
 * Every file, for a linter that takes them all: an entry that gives it fewer still runs it again once its configuration
 * changed, whatever that is called.
 */
const ANY_FILE = ['**/*'];

/**
 * What changes the result of a Ruby linter beside the files it takes: its configuration, which may inherit from files
 * of any name, and the version of the gem.
 */
const RUBY_SETTINGS = ['**/*.{yaml,yml}', '**/.rubocop', '**/Gemfile.lock'];

/**
 * A linter the kit knows by name.
 */
interface LinterPreset extends Linter {
  /**
   * What the project must have for the linter to check it, where a file the linter is skipped without (`whenFiles`)
   * does not say it: none for a linter that needs nothing more. The reference of the presets prints it.
   */
  readonly needs: Option.Option<string>;
}

/**
 * The linters the kit knows, by name. Each fails on what the project calls an error, corrects no file, and passes over
 * a changed file the project tells it to ignore: the flags that make it so are part of its command
 * (`docs/research/linter-commands.md` of the project says why each is there). ESLint and Oxlint name no file they need,
 * and Ruff none either: each has several names for its configuration, and ESLint says itself where it finds none or
 * one of the old form, which a skip would hide. A code that a tool uses for its findings and for its own trouble alike
 * counts as findings (`findingsExitCodes`), since the agent reads the tool's words either way.
 */
export const LINTER_PRESETS = LookupTable.make<LinterPresetName, LinterPreset>({
  biome: {
    findings: Option.none(),
    findingsExitCodes: Option.some([1]),
    globs: ['**/*'],
    missingHint: NODE_PACKAGE_HINT,
    needs: Option.none(),
    rerunOn: ANY_FILE,
    run: ['node_modules/.bin/biome', 'lint', '--files-ignore-unknown=true', '--no-errors-on-unmatched', FILES_PLACEHOLDER],
    whenFiles: BIOME_MARKERS,
    wrapIf: Option.none(),
  },
  'clang-tidy': {
    findings: Option.some('clang-tidy'),
    findingsExitCodes: Option.some([1]),
    globs: CPP_SOURCE_GLOBS,
    missingHint: CLANG_TIDY_HINT,
    needs: Option.some('a compile database (`compile_commands.json`) in the folder of a source or one above it'),
    rerunOn: [...CPP_HEADER_GLOBS, ...CPP_MODULE_GLOBS, '**/.clang-tidy', '**/compile_commands.json', '**/compile_flags.txt'],
    run: ['clang-tidy', '--quiet', '--use-color=false', '--warnings-as-errors=*', FILES_PLACEHOLDER],
    whenFiles: ['.clang-tidy'],
    wrapIf: Option.none(),
  },
  eslint: {
    findings: Option.none(),
    findingsExitCodes: Option.some([1]),
    globs: ['**/*'],
    missingHint: NODE_PACKAGE_HINT,
    needs: Option.some('ESLint 8.51 or later with a flat configuration (`eslint.config.js`); with an `.eslintrc` file ESLint refuses the command'),
    rerunOn: ANY_FILE,
    run: ['node_modules/.bin/eslint', '--no-warn-ignored', FILES_PLACEHOLDER],
    whenFiles: [],
    wrapIf: Option.none(),
  },
  // Go checks packages, and refuses files of more than one folder on a command line.
  'go-vet': {
    findings: Option.none(),
    // Up to Go 1.19 a finding exits with 2.
    findingsExitCodes: Option.some([1, 2]),
    globs: GO_GLOBS,
    missingHint: Option.some('install Go'),
    needs: Option.none(),
    rerunOn: ['**/go.mod', '**/go.sum', '**/go.work', '**/*.{c,h,s}'],
    run: ['go', 'vet', './...'],
    whenFiles: ['go.mod'],
    wrapIf: Option.none(),
  },
  oxlint: {
    findings: Option.none(),
    findingsExitCodes: Option.some([1]),
    globs: ['**/*'],
    missingHint: NODE_PACKAGE_HINT,
    needs: Option.none(),
    rerunOn: ANY_FILE,
    run: ['node_modules/.bin/oxlint', '--no-error-on-unmatched-pattern', FILES_PLACEHOLDER],
    whenFiles: [],
    wrapIf: Option.none(),
  },
  rubocop: {
    findings: Option.none(),
    findingsExitCodes: Option.some([1]),
    globs: RUBY_GLOBS,
    missingHint: rubyHint('rubocop'),
    needs: Option.none(),
    rerunOn: RUBY_SETTINGS,
    run: ['rubocop', '--force-exclusion', FILES_PLACEHOLDER],
    whenFiles: RUBOCOP_MARKERS,
    wrapIf: BUNDLE_EXEC,
  },
  ruff: {
    findings: Option.none(),
    findingsExitCodes: Option.some([1]),
    globs: PYTHON_GLOBS,
    missingHint: RUFF_HINT,
    needs: Option.none(),
    rerunOn: ['**/*.toml'],
    // `fix` and `fix-only` of a project's configuration each make a plain `ruff check` correct files.
    run: ['ruff', 'check', '--no-fix', '--no-fix-only', '--force-exclude', FILES_PLACEHOLDER],
    whenFiles: [],
    wrapIf: Option.none(),
  },
  standardrb: {
    findings: Option.none(),
    findingsExitCodes: Option.some([1]),
    globs: RUBY_GLOBS,
    missingHint: rubyHint('standard'),
    needs: Option.none(),
    rerunOn: RUBY_SETTINGS,
    run: ['standardrb', '--no-fix', '--force-exclusion', FILES_PLACEHOLDER],
    whenFiles: STANDARD_MARKERS,
    wrapIf: BUNDLE_EXEC,
  },
  // A file named beside a `tsconfig.json` is an error, and a type error may lie in a file that did not change.
  tsc: {
    findings: Option.some('tsc'),
    findingsExitCodes: Option.some([1, 2]),
    globs: ['**/*.{ts,mts,cts,tsx}'],
    missingHint: NODE_PACKAGE_HINT,
    needs: Option.some('a `tsconfig.json` that names the files to check; one that only lists `references` has nothing checked'),
    rerunOn: ['**/*.{cjs,js,json,jsx,mjs}', '**/bun.lock', '**/pnpm-lock.yaml', '**/yarn.lock'],
    run: ['node_modules/.bin/tsc', '--noEmit', '--pretty', 'false'],
    whenFiles: ['tsconfig.json'],
    wrapIf: Option.none(),
  },
});
