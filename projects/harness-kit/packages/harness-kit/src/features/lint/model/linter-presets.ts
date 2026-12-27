// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { LookupTable } from '@microeinhundert/effect-kit';
import { Option, Schema } from 'effect';

import { FILES_PLACEHOLDER, type Linter } from '#src/features/lint/model/linter.ts';
import { CLANG_TIDY_HINT, CPP_SOURCE_GLOBS } from '#src/features/project-tool/model/tool-ecosystems.ts';

/**
 * The linters the kit knows by name.
 */
export const LinterPresetNameSchema = Schema.Literals(['clang-tidy']);

/**
 * The name of a linter the kit knows.
 */
export type LinterPresetName = typeof LinterPresetNameSchema.Type;

/**
 * The linters the kit knows, by name. None changes a file, and each exits with 0 only where it found nothing to fix:
 * the flags that make it so are part of its command (`docs/research/linter-commands.md` of the project says why each is
 * there).
 */
export const LINTER_PRESETS = LookupTable.make<LinterPresetName, Linter>({
  'clang-tidy': {
    findings: Option.some('clang-tidy'),
    globs: CPP_SOURCE_GLOBS,
    missingHint: CLANG_TIDY_HINT,
    run: ['clang-tidy', '--quiet', '--use-color=false', '--warnings-as-errors=*', FILES_PLACEHOLDER],
    whenFile: Option.some('.clang-tidy'),
    wrapIf: Option.none(),
  },
});
