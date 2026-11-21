import { STUDIO_LINT } from '@studio/oxlint-config/preset';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * The package's Oxlint configuration: the Studio's shared preset and the package's architecture rule (the `shared`
 * plugin in `tooling/lint/`).
 */
const SHARED_LINT: OxlintConfig = {
  ...STUDIO_LINT,
  jsPlugins: [...(STUDIO_LINT.jsPlugins ?? []), './tooling/lint/shared-plugin.ts'],
  rules: { ...STUDIO_LINT.rules, 'shared/hexagonal-architecture': 'error' },
};

export default defineConfig({
  fmt: {
    printWidth: 220,
    singleQuote: true,
    sortImports: true,
    sortPackageJson: { sortScripts: true },
  },
  lint: SHARED_LINT,
  test: {
    include: ['tests/**/*.test.ts'],
    // Test files of one worker share a module graph; a test keeps its state in its own scope or resets it.
    isolate: false,
    restoreMocks: true,
    unstubGlobals: true,
  },
});
