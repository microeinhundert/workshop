// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { LookupTable } from '@microeinhundert/effect-kit';
import { Option, Schema } from 'effect';

import { FILE_PLACEHOLDER } from '#src/features/format/model/formatter.ts';
import type { ProjectTool } from '#src/features/project-tool/model/project-tool.ts';
import {
  BIOME_MARKERS,
  BUNDLE_EXEC,
  CLANG_FORMAT_HINT,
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
 * The formatters the kit knows by name.
 */
export const FormatterPresetNameSchema = Schema.Literals(['biome', 'clang-format', 'gofmt', 'oxfmt', 'prettier', 'rubocop', 'ruff', 'standardrb']);

/**
 * The name of a formatter the kit knows.
 */
export type FormatterPresetName = typeof FormatterPresetNameSchema.Type;

/**
 * The formatters the kit knows, by name. The program of each Node formatter is the project's own, found in its package
 * manager's module folders, and its hint names that manager's install command. RuboCop, Ruff and Standard format a file
 * named on their command line though the project excludes it, unless a flag forces the exclusion.
 */
export const FORMATTER_PRESETS = LookupTable.make<FormatterPresetName, ProjectTool>({
  biome: {
    globs: ['**/*'],
    missingHint: NODE_PACKAGE_HINT,
    run: ['node_modules/.bin/biome', 'format', '--write', '--files-ignore-unknown=true', '--no-errors-on-unmatched', FILE_PLACEHOLDER],
    whenFiles: BIOME_MARKERS,
    wrapIf: Option.none(),
  },
  'clang-format': {
    globs: [...CPP_SOURCE_GLOBS, ...CPP_HEADER_GLOBS, ...CPP_MODULE_GLOBS],
    missingHint: CLANG_FORMAT_HINT,
    // Where no `.clang-format` covers a file, as where an entry
    // replaces `whenFile`, clang-format would write LLVM's style.
    run: ['clang-format', '-i', '--fallback-style=none', FILE_PLACEHOLDER],
    whenFiles: ['.clang-format'],
    wrapIf: Option.none(),
  },
  gofmt: {
    globs: GO_GLOBS,
    missingHint: Option.some('install Go, which brings gofmt'),
    run: ['gofmt', '-w', FILE_PLACEHOLDER],
    whenFiles: [],
    wrapIf: Option.none(),
  },
  oxfmt: {
    globs: ['**/*'],
    missingHint: NODE_PACKAGE_HINT,
    run: ['node_modules/.bin/oxfmt', '--write', '--no-error-on-unmatched-pattern', FILE_PLACEHOLDER],
    // A `vite.config.*` is none of them: oxfmt reads one only where `vp` started it, and would write its own defaults
    // here. Each name was tried on oxfmt 0.82.0, which reads no other extension of `oxfmt.config`.
    whenFiles: ['.oxfmtrc.json', '.oxfmtrc.jsonc', 'oxfmt.config.ts', 'oxfmt.config.mts'],
    wrapIf: Option.none(),
  },
  prettier: {
    globs: ['**/*'],
    missingHint: NODE_PACKAGE_HINT,
    run: ['node_modules/.bin/prettier', '--write', '--ignore-unknown', '--log-level', 'warn', FILE_PLACEHOLDER],
    whenFiles: [],
    wrapIf: Option.none(),
  },
  rubocop: {
    globs: RUBY_GLOBS,
    missingHint: rubyHint('rubocop'),
    run: ['rubocop', '--autocorrect', '--force-exclusion', FILE_PLACEHOLDER],
    whenFiles: RUBOCOP_MARKERS,
    wrapIf: BUNDLE_EXEC,
  },
  ruff: {
    globs: PYTHON_GLOBS,
    missingHint: RUFF_HINT,
    run: ['ruff', 'format', '--force-exclude', FILE_PLACEHOLDER],
    whenFiles: [],
    wrapIf: Option.none(),
  },
  standardrb: {
    globs: RUBY_GLOBS,
    missingHint: rubyHint('standard'),
    run: ['standardrb', '--fix', '--force-exclusion', FILE_PLACEHOLDER],
    whenFiles: STANDARD_MARKERS,
    wrapIf: BUNDLE_EXEC,
  },
});
