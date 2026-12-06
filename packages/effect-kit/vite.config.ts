import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // The two places that spawn a process and hold its handle: they read both outputs to their end.
    files: ['src/shared/lib/run-process.ts', 'src/shared/lib/stream-process-lines.ts'],
    rules: {
      'house/no-raw-child-process-spawn': 'off',
    },
  },
  {
    // The failure is returned to the code that ran the process in the same program; it crosses no wire, so it keeps the
    // platform's error as its cause.
    files: ['src/shared/lib/process-failures.ts'],
    rules: {
      'house/no-encoded-failure-cause': 'off',
    },
  },
  {
    // Vite takes its configuration as a default export.
    files: ['vite.config.ts'],
    rules: {
      'import/no-default-export': 'off',
    },
  },
  {
    // The package's entry names each module of the kit once, so that `import { LookupTable } from '@microeinhundert/effect-kit'`
    // reads like an Effect module import; the browser entry, which a browser build resolves the package to, names those
    // that run in a browser.
    files: ['src/app/effect-kit.ts', 'src/app/effect-kit-browser.ts'],
    rules: {
      'house/no-re-export': 'off',
    },
  },
];

/**
 * The lint configuration for this package: the shared preset of `@microeinhundert/oxlint-config` with its house rules, with
 * this package's import alias and exemptions.
 */
const PACKAGE_LINT: OxlintConfig = {
  ...HOUSE_PRESET,
  overrides: [...(HOUSE_PRESET.overrides ?? []), ...PACKAGE_EXEMPTIONS],
};

export default defineConfig({
  lint: PACKAGE_LINT,
  test: {
    // `npm run test:coverage` fails below 90% of the lines, the branches or the functions of the package's src/, all of it.
    coverage: {
      enabled: COVERAGE,
      include: ['src/**/*.ts'],
      provider: 'v8',
      // A failing suite still prints the coverage table and the thresholds it misses, so one run shows both.
      reportOnFailure: true,
      thresholds: {
        branches: 90,
        functions: 90,
        lines: 90,
      },
    },
    include: ['tests/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    unstubGlobals: true,
  },
});
