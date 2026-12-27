// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { LookupTable } from '@microeinhundert/effect-kit';
import { Option, Schema } from 'effect';

import { FILE_PLACEHOLDER } from '#src/features/format/model/formatter.ts';
import type { ProjectTool } from '#src/features/project-tool/model/project-tool.ts';
import {
  BIOME_MARKER,
  BUNDLE_EXEC,
  CLANG_FORMAT_HINT,
  CPP_HEADER_GLOBS,
  CPP_MODULE_GLOBS,
  CPP_SOURCE_GLOBS,
  GO_GLOBS,
  NODE_PACKAGE_HINT,
  PYTHON_GLOBS,
  RUBOCOP_MARKER,
  RUBY_GLOBS,
  rubyHint,
  RUFF_HINT,
  STANDARD_MARKER,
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
 * The formatters the kit knows, by name. The program of each Node formatter is the project's own, found in its
 * package manager's module folders, and its hint names that manager's install command.
 */
export const FORMATTER_PRESETS = LookupTable.make<FormatterPresetName, ProjectTool>({
  biome: {
    globs: ['**/*'],
    missingHint: NODE_PACKAGE_HINT,
    run: ['node_modules/.bin/biome', 'format', '--write', '--files-ignore-unknown=true', '--no-errors-on-unmatched', FILE_PLACEHOLDER],
    whenFile: BIOME_MARKER,
    wrapIf: Option.none(),
  },
  'clang-format': {
    globs: [...CPP_SOURCE_GLOBS, ...CPP_HEADER_GLOBS, ...CPP_MODULE_GLOBS],
    missingHint: CLANG_FORMAT_HINT,
    // Where no `.clang-format` covers a file, as where an entry replaces `whenFile`, clang-format would write LLVM's
    // style.
    run: ['clang-format', '-i', '--fallback-style=none', FILE_PLACEHOLDER],
    whenFile: Option.some('.clang-format'),
    wrapIf: Option.none(),
  },
  gofmt: {
    globs: GO_GLOBS,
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
    whenFile: RUBOCOP_MARKER,
    wrapIf: BUNDLE_EXEC,
  },
  ruff: {
    globs: PYTHON_GLOBS,
    missingHint: RUFF_HINT,
    run: ['ruff', 'format', FILE_PLACEHOLDER],
    whenFile: Option.none(),
    wrapIf: Option.none(),
  },
  standardrb: {
    globs: RUBY_GLOBS,
    missingHint: rubyHint('standard'),
    run: ['standardrb', '--fix', FILE_PLACEHOLDER],
    whenFile: STANDARD_MARKER,
    wrapIf: BUNDLE_EXEC,
  },
});
