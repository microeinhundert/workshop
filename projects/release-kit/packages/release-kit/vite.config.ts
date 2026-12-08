import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { PRE_EFFECT_MODULE_RULES } from '@microeinhundert/oxlint-config/pre-effect-module';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // Vite takes its configuration as a default export, and so does Oxlint a plugin.
    files: ['vite.config.ts', 'tooling/lint/release-kit-plugin.ts'],
    rules: {
      'import/no-default-export': 'off',
    },
  },
  {
    // The library's entry names each module of the published surface once, so that a configuration imports
    // `defineConfig` and the configuration's types from `@microeinhundert/release-kit` instead of from deep paths.
    files: ['src/app/release-kit.ts'],
    rules: {
      'house/no-re-export': 'off',
    },
  },
  {
    // The bin checks the platform and Node version before it loads anything else, on whatever Node starts it, so it may
    // not import Effect or a module that does; the committed stand-in that npm links before the build is held to the
    // same rules.
    files: ['src/app/bin.ts', 'bin/release-kit.mjs'],
    rules: PRE_EFFECT_MODULE_RULES,
  },
  {
    // The command line ends its process once it has answered, also with 0, which Effect's `runMain` leaves to the event
    // loop: a configuration module that keeps a timer would otherwise hold the job's step. Only Node's `process` ends a
    // process, and importing `node:process` would read standard input when the module loads.
    files: ['src/app/process-exit.ts'],
    rules: {
      'no-restricted-properties': 'off',
      'unicorn/no-process-exit': 'off',
    },
  },
];

/**
 * The workspace packages release-kit imports, which are not published, so the bundle and its declarations carry them:
 * named one by one, since the repository's private packages share release-kit's published scope.
 */
const BUNDLED_WORKSPACES = [/^@microeinhundert\/effect-kit(?:\/|$)/u, /^@microeinhundert\/kit-foundation(?:\/|$)/u];

/**
 * The lint configuration for this package: the shared preset of `@microeinhundert/oxlint-config` with its house rules,
 * release-kit's architecture rule (the `release-kit` plugin in `tooling/lint/`) and this package's exemptions.
 */
const PACKAGE_LINT: OxlintConfig = {
  ...HOUSE_PRESET,
  jsPlugins: [...(HOUSE_PRESET.jsPlugins ?? []), './tooling/lint/release-kit-plugin.ts'],
  overrides: [...(HOUSE_PRESET.overrides ?? []), ...PACKAGE_EXEMPTIONS],
  rules: {
    ...HOUSE_PRESET.rules,
    'release-kit/hexagonal-architecture': 'error',
  },
};

export default defineConfig({
  lint: PACKAGE_LINT,
  pack: {
    // The workspace packages release-kit uses are bundled, code and declarations, since they are not published; Effect
    // and `@effect/platform-node` stay the published package's dependencies.
    deps: {
      alwaysBundle: BUNDLED_WORKSPACES,
      dts: {
        alwaysBundle: BUNDLED_WORKSPACES,
      },
    },
    // The library's declarations beside its bundle (`release-kit.d.mts`), emitted from `tsconfig.declarations.json`,
    // whose program is `src/` alone.
    dts: {
      tsconfig: 'tsconfig.declarations.json',
    },
    entry: {
      cli: 'src/app/bin.ts',
      'release-kit': 'src/app/release-kit.ts',
    },
    format: 'esm',
    platform: 'node',
  },
  test: {
    // `npm run test:coverage` fails below 90% of the lines, the branches or the functions of the package's src/, all of
    // it but the bin's entry modules and the process exit, which run only in the bin (`tests/app/cli.test.ts` runs it).
    coverage: {
      enabled: COVERAGE,
      exclude: ['src/app/bin.ts', 'src/app/cli.ts', 'src/app/process-exit.ts'],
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
