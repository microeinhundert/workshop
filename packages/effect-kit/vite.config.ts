import { STUDIO_LINT } from '@studio/oxlint-config/preset';
import { Config, Effect } from 'effect';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // The one place that spawns a process and holds its handle: it reads both outputs to their end.
    files: ['src/shared/lib/run-process.ts'],
    rules: {
      'studio/no-raw-child-process-spawn': 'off',
    },
  },
  {
    // The failure is returned to the code that ran the process in the same program; it crosses no wire, so it keeps the
    // platform's error as its cause.
    files: ['src/shared/lib/process-failures.ts'],
    rules: {
      'studio/no-encoded-failure-cause': 'off',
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
    // The package's entry names each module of the kit once, so that `import { LookupTable } from '@studio/effect-kit'`
    // reads like an Effect module import; the browser entry, which a browser build resolves the package to, names those
    // that run in a browser.
    files: ['src/app/effect-kit.ts', 'src/app/effect-kit-browser.ts'],
    rules: {
      'studio/no-re-export': 'off',
    },
  },
];

/**
 * The lint configuration for this package: the shared preset of `@studio/oxlint-config` with its house rules, with
 * this package's import alias and exemptions.
 */
const PACKAGE_LINT: OxlintConfig = {
  ...STUDIO_LINT,
  overrides: [...(STUDIO_LINT.overrides ?? []), ...PACKAGE_EXEMPTIONS],
};

/**
 * Whether this is the test run of `npm run test:coverage`, which sets `STUDIO_COVERAGE`; read as `Config.Boolean`. It
 * turns the coverage on here, so the script passes Vitest no flag and arguments after `npm run test:coverage --` (`run`,
 * files, `--coverage.include`) read as they would after `vp test`.
 */
const COVERAGE = Config.Boolean('STUDIO_COVERAGE').pipe(Config.withDefault(false), Effect.runSync);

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
