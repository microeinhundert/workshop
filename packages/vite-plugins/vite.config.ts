import { STUDIO_LINT } from '@studio/oxlint-config/preset';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * Where the preset's application rules do not fit this package: every module is build tooling that Vite runs, with no
 * application runtime, so a plugin runs its own effects and its failures cross no wire.
 */
const BUILD_TOOLING_EXEMPTIONS: NonNullable<OxlintConfig['overrides']>[number] = {
  files: ['src/**'],
  rules: {
    'studio/no-detached-effect-run': 'off',
    'studio/no-effect-promise': 'off',
    'studio/no-encoded-failure-cause': 'off',
  },
};

export default defineConfig({
  fmt: {
    printWidth: 220,
    singleQuote: true,
    sortImports: true,
    sortPackageJson: {
      sortScripts: true,
    },
  },
  lint: {
    ...STUDIO_LINT,
    overrides: [...(STUDIO_LINT.overrides ?? []), BUILD_TOOLING_EXEMPTIONS],
  },
});
