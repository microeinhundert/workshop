// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { LookupTable } from '@microeinhundert/effect-kit';
import { Option, Schema } from 'effect';

import { FILES_PLACEHOLDER, type Linter } from '#src/features/lint/model/linter.ts';
import { BIOME_MARKERS, BUNDLE_EXEC, CLANG_TIDY_HINT, CPP_SOURCE_GLOBS, GO_GLOBS, NODE_PACKAGE_HINT, PYTHON_GLOBS, RUBOCOP_MARKERS, RUBY_GLOBS, rubyHint, RUFF_HINT, STANDARD_MARKERS } from '#src/features/project-tool/model/tool-ecosystems.ts';

/**
 * The linters the kit knows by name.
 */
export const LinterPresetNameSchema = Schema.Literals(['biome', 'clang-tidy', 'eslint', 'go-vet', 'oxlint', 'rubocop', 'ruff', 'standardrb', 'tsc']);

/**
 * The name of a linter the kit knows.
 */
export type LinterPresetName = typeof LinterPresetNameSchema.Type;

/**
 * The linters the kit knows, by name. Each fails on what the project calls an error, corrects no file, and passes over
 * a changed file the project tells it to ignore: the flags that make it so are part of its command
 * (`docs/research/linter-commands.md` of the project says why each is there). ESLint and Oxlint name no file they need,
 * and Ruff none either: each has several names for its configuration, and ESLint says itself where it finds none.
 */
export const LINTER_PRESETS = LookupTable.make<LinterPresetName, Linter>({
  biome: {
    findings: Option.none(),
    globs: ['**/*'],
    missingHint: NODE_PACKAGE_HINT,
    run: ['node_modules/.bin/biome', 'lint', '--files-ignore-unknown=true', '--no-errors-on-unmatched', FILES_PLACEHOLDER],
    whenFiles: BIOME_MARKERS,
    wrapIf: Option.none(),
  },
  'clang-tidy': {
    findings: Option.some('clang-tidy'),
    globs: CPP_SOURCE_GLOBS,
    missingHint: CLANG_TIDY_HINT,
    run: ['clang-tidy', '--quiet', '--use-color=false', '--warnings-as-errors=*', FILES_PLACEHOLDER],
    whenFiles: ['.clang-tidy'],
    wrapIf: Option.none(),
  },
  eslint: {
    findings: Option.none(),
    globs: ['**/*'],
    missingHint: NODE_PACKAGE_HINT,
    run: ['node_modules/.bin/eslint', '--no-warn-ignored', FILES_PLACEHOLDER],
    whenFiles: [],
    wrapIf: Option.none(),
  },
  // Go checks packages, and refuses files of more than one folder on a command line.
  'go-vet': {
    findings: Option.none(),
    globs: GO_GLOBS,
    missingHint: Option.some('install Go'),
    run: ['go', 'vet', './...'],
    whenFiles: ['go.mod'],
    wrapIf: Option.none(),
  },
  oxlint: {
    findings: Option.none(),
    globs: ['**/*'],
    missingHint: NODE_PACKAGE_HINT,
    run: ['node_modules/.bin/oxlint', '--no-error-on-unmatched-pattern', FILES_PLACEHOLDER],
    whenFiles: [],
    wrapIf: Option.none(),
  },
  rubocop: {
    findings: Option.none(),
    globs: RUBY_GLOBS,
    missingHint: rubyHint('rubocop'),
    run: ['rubocop', '--force-exclusion', FILES_PLACEHOLDER],
    whenFiles: RUBOCOP_MARKERS,
    wrapIf: BUNDLE_EXEC,
  },
  ruff: {
    findings: Option.none(),
    globs: PYTHON_GLOBS,
    missingHint: RUFF_HINT,
    // `fix` and `fix-only` of a project's configuration each make a plain `ruff check` correct files.
    run: ['ruff', 'check', '--no-fix', '--no-fix-only', '--force-exclude', FILES_PLACEHOLDER],
    whenFiles: [],
    wrapIf: Option.none(),
  },
  standardrb: {
    findings: Option.none(),
    globs: RUBY_GLOBS,
    missingHint: rubyHint('standard'),
    run: ['standardrb', '--no-fix', '--force-exclusion', FILES_PLACEHOLDER],
    whenFiles: STANDARD_MARKERS,
    wrapIf: BUNDLE_EXEC,
  },
  // A file named beside a `tsconfig.json` is an error, and a type error may lie in a file that did not change.
  tsc: {
    findings: Option.some('tsc'),
    globs: ['**/*.{ts,mts,cts,tsx}'],
    missingHint: NODE_PACKAGE_HINT,
    run: ['node_modules/.bin/tsc', '--noEmit', '--pretty', 'false'],
    whenFiles: ['tsconfig.json'],
    wrapIf: Option.none(),
  },
});
