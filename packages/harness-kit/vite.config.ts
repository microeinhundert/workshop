import { STUDIO_LINT } from '@studio/oxlint-config/preset';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

import { PACKAGE_ENTRIES } from './tooling/pack/package-entries.ts';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // Vite takes its configuration as a default export.
    files: ['vite.config.ts'],
    rules: {
      'import/no-default-export': 'off',
    },
  },
  {
    // Each published entry names the modules of its subpath once, so that a consumer imports them from
    // `@studio/harness-kit`, `@studio/harness-kit/testing` or `@studio/harness-kit/effect` (and its subpaths) instead of from deep paths;
    // the same exemption as the entry of `@studio/effect-kit`.
    files: ['src/app/effect.ts', 'src/app/effect-cli.ts', 'src/app/effect-platform-node.ts', 'src/app/effect-process.ts', 'src/app/effect-testing.ts', 'src/app/github-adapter.ts', 'src/app/harness-kit.ts', 'src/app/testing.ts'],
    rules: {
      'studio/no-re-export': 'off',
    },
  },
  {
    // The coverage check runs as a local script, and an external call's failure goes back to the hook or command that
    // made the call in the same process; neither crosses a wire, so their causes may encode.
    files: ['src/shared/model/protocol-failures.ts', 'tooling/coverage-matrix/issue-states.ts'],
    rules: {
      'studio/no-encoded-failure-cause': 'off',
    },
  },
  {
    // The session state is refused when another user owns it, and Effect has no API for the user the process runs as. It
    // reads Node's `process` global rather than importing `node:process`, whose module facade reads every property of
    // `process`, standard input included, when the bin loads.
    files: ['src/features/session/api/state-entry.ts'],
    rules: {
      'no-restricted-properties': 'off',
    },
  },
  {
    // The `/effect` exports are the pinned Effect itself, all of it, so that a custom policy has every module of the copy the
    // bin runs on. Its cost is paid once, in `vp pack`, which bundles the modules into shared chunks: nothing loads the
    // barrel's modules one by one.
    files: ['src/app/effect.ts', 'src/app/effect-cli.ts', 'src/app/effect-platform-node.ts', 'src/app/effect-process.ts', 'src/app/effect-testing.ts'],
    rules: {
      'oxc/no-barrel-file': 'off',
    },
  },
  {
    // The bin turns on Node's compile cache before it loads the command line, so a warm hook does not compile the bundle
    // and the type-stripped configuration on every tool call; only Node's `node:module` offers it.
    files: ['src/app/bin.ts'],
    rules: {
      'effecttsgo/node-builtin-import': 'off',
      'import/no-nodejs-modules': [
        'error',
        {
          allow: ['node:module'],
        },
      ],
    },
  },
  {
    // The command line ends its process once it has answered, also with 0, which Effect's `runMain` leaves to the event
    // loop: a configuration module that keeps a timer would otherwise hold the hook. Only Node's `process` ends a process,
    // and importing `node:process` would read standard input when the module loads.
    files: ['src/app/process-exit.ts'],
    rules: {
      'no-restricted-properties': 'off',
      'unicorn/no-process-exit': 'off',
    },
  },
  {
    // A built-in constructor's rule is a `Policy<never>` (`PolicyRule`), built where no services are given, so the
    // keep-awake rule is its own entry point: it provides the machine's processes and the session state on Node.
    files: ['src/features/power/lib/keep-awake-constructor.ts'],
    rules: {
      'effecttsgo/strict-effect-provide': 'off',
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

export default defineConfig({
  lint: PACKAGE_LINT,
  pack: {
    // Every entry in one run: Effect and the kit go into chunks the entries share, so a configuration that imports
    // `@studio/harness-kit/effect` loads the copy the bin already loaded. Dependencies are bundled too, since loading
    // Effect unbundled from node_modules alone takes longer than a hook's startup budget.
    deps: {
      alwaysBundle: [/.*/u],
      onlyBundle: false,
    },
    // Types come from the source, through the `types` condition of each export.
    dts: false,
    entry: PACKAGE_ENTRIES,
    format: 'esm',
    // Node parses less: a warm hook runs in about 130 ms minified against about 170 ms without.
    minify: true,
    platform: 'node',
  },
  test: {
    // `npm run test:coverage` fails below 90% of the lines and of the branches of the package's src/, all of it.
    coverage: {
      include: ['src/**/*.ts'],
      provider: 'v8',
      thresholds: {
        branches: 90,
        lines: 90,
      },
    },
    include: ['tests/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    unstubGlobals: true,
  },
});
