import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { PRE_EFFECT_MODULE_RULES } from '@microeinhundert/oxlint-config/pre-effect-module';
import { HOUSE_LINT } from '@microeinhundert/oxlint-config/preset';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';
import { configDefaults } from 'vite-plus/test/config';

import { DECLARATIONS_TSCONFIG, PACKAGE_ENTRIES } from './tooling/pack/package-entries.ts';
import { SHELL_SYNTAX_CHUNK } from './tooling/pack/shell-syntax-chunk.ts';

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
    // `@microeinhundert/harness-kit`, `@microeinhundert/harness-kit/testing`, `@microeinhundert/harness-kit/effect`
    // (and its subpaths) or an adapter's subpath such as `@microeinhundert/harness-kit/jira` instead of from deep
    // paths; the same exemption as the entry of `@microeinhundert/effect-kit`.
    files: ['src/app/effect.ts', 'src/app/effect-cli.ts', 'src/app/effect-platform-node.ts', 'src/app/effect-process.ts', 'src/app/effect-testing.ts', 'src/app/github-adapter.ts', 'src/app/harness-kit.ts', 'src/app/jira-adapter.ts', 'src/app/testing.ts'],
    rules: {
      'house/no-re-export': 'off',
    },
  },
  {
    // The coverage check and the instruction measurement run as local scripts, and an external call's or the keep-awake
    // command's failure goes back to the hook or command that made the call in the same process; none crosses a wire, so
    // their causes may encode.
    files: ['src/features/power/model/power-failures.ts', 'src/shared/model/protocol-failures.ts', 'tooling/coverage-matrix/coverage-matrix-failures.ts', 'tooling/instruction-count/measurement-failures.ts'],
    rules: {
      'house/no-encoded-failure-cause': 'off',
    },
  },
  {
    // A rule's test names the code it checks in strings that hold `${…}` as text.
    files: ['tests/tooling/lint/**'],
    rules: {
      'eslint/no-template-curly-in-string': 'off',
    },
  },
  {
    // The kit's own rule applies to its source, where a copy of the editing tools would go unnoticed by a Policy.
    files: ['src/**'],
    rules: {
      'harness-kit/no-editing-tools-copy': 'error',
    },
  },
  {
    // The one list of the editing tools, which every Policy reads.
    files: ['src/features/protection/model/editing-tools.ts'],
    rules: {
      'harness-kit/no-editing-tools-copy': 'off',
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
    // The bin checks the platform and Node version before it loads anything else, on whatever Node starts it, so neither
    // it nor its check may import Effect or a module that does: they read Node's `process` global and use the language's
    // own arrays, strings, numbers and comparisons. Only once the check has passed does the bin turn on Node's compile
    // cache and registers its resolution of the bundle's chunks (`bundle-resolution.ts`), which only `node:module` offers,
    // through `process.getBuiltinModule`, since an old Node fails to link a static import of an export it lacks before
    // any code runs.
    files: ['src/app/bin.ts', 'src/app/bundle-resolution.ts', 'src/app/supported-environment.ts'],
    rules: PRE_EFFECT_MODULE_RULES,
  },
  {
    // Vitest's global setup gives every worker, and every git a test spawns, the run's own empty global git
    // configuration through the environment the workers inherit, which only Node's `process` sets; it runs in Vitest's
    // own process, before any test, as an entry point of its own that provides its platform layer and hands Vitest the
    // promise it awaits.
    files: ['tests/helpers/git-config-isolation.ts'],
    rules: {
      'effecttsgo/process-env': 'off',
      'effecttsgo/strict-effect-provide': 'off',
      'eslint/no-restricted-properties': 'off',
      'house/no-mutation': 'off',
    },
  },
  {
    // The `harness-kit` command npm links is a committed stand-in for the bundled bin, since `npm ci` links executables
    // before the `prepare` script builds `dist/`: it may import nothing but a Node builtin, which exists before the
    // install, and runs on whatever Node starts it, so it is held to the same rules as the bin's own check.
    files: ['bin/harness-kit.mjs'],
    rules: PRE_EFFECT_MODULE_RULES,
  },
  {
    // `checkedRegExp` compiles the regular expressions of the configuration, whose texts `RegExpTextSchema` refuses at
    // decoding unless they compile, and `compilesAsRegExp` is that check: the one place a pattern from configuration
    // becomes a `RegExp`.
    files: ['src/shared/model/regexp-text.ts'],
    rules: {
      'house/no-unchecked-dynamic-regexp': 'off',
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
];

/**
 * The suites that measure how long the bundled bin takes. They run in a group of their own, one file at a time, after
 * every other suite has finished, so that no other suite competes for the machine while they measure; list a suite here
 * to move it.
 */
const TIMING_SUITES = ['tests/app/cli.startup.test.ts'];

/**
 * The suites of the kit's own lint rule (`tooling/lint/`), which run where Vitest installs its globals for RuleTester.
 */
const LINT_RULE_SUITES = ['tests/tooling/lint/**/*.test.ts'];

/**
 * The workspace packages the kit imports, which are not published, so the bundle and its declarations carry them: named
 * one by one, since the repository's private packages share the kit's published scope.
 */
const BUNDLED_WORKSPACES = [/^@microeinhundert\/effect-kit(?:\/|$)/u, /^@microeinhundert\/harness-kit-shell-syntax(?:\/|$)/u];

/**
 * The lint configuration for this package: the shared preset of `@microeinhundert/oxlint-config` with its house rules, with
 * this package's import alias and exemptions.
 */
const PACKAGE_LINT: OxlintConfig = {
  ...HOUSE_LINT,
  jsPlugins: [...(HOUSE_LINT.jsPlugins ?? []), './tooling/lint/harness-kit-plugin.ts'],
  overrides: [...(HOUSE_LINT.overrides ?? []), ...PACKAGE_EXEMPTIONS],
};

export default defineConfig({
  lint: PACKAGE_LINT,
  pack: {
    // Every entry in one run: Effect and the kit go into chunks the entries share, so a configuration that imports
    // `@microeinhundert/harness-kit/effect` loads the copy the bin already loaded. Dependencies are bundled too, since
    // loading Effect unbundled from node_modules alone takes longer than a hook's startup budget, and so are the
    // workspace packages the kit uses (`@microeinhundert/harness-kit-shell-syntax`, `@microeinhundert/effect-kit`), which are not published.
    deps: {
      alwaysBundle: [/.*/u],
      // The declarations carry the types of the workspace packages too, and name Effect's by import: Effect and
      // `@effect/platform-node` are the published package's dependencies for their types alone, at the versions the
      // bundle is built with.
      dts: {
        alwaysBundle: BUNDLED_WORKSPACES,
        neverBundle: [/^effect(?:\/|$)/u, /^@effect\//u],
      },
      onlyBundle: false,
    },
    // Each entry's declarations beside its bundle (`<name>.d.mts`), which the `types` condition of its export names.
    // They are emitted from `tsconfig.declarations.json`, whose program is `src/` alone: the package's type check also
    // covers its tests, tooling and the repository's configuration, which lie outside the declarations' root, and the
    // emit writes the declaration of a file outside the package beside that file, outside `dist/`
    // (`tooling/pack/declaration-emit.ts`, checked by its test).
    dts: {
      tsconfig: DECLARATIONS_TSCONFIG,
    },
    entry: PACKAGE_ENTRIES,
    format: 'esm',
    inputOptions: {
      // An entry chunk may export more than its entry module, which the `shell-syntax` group below needs (Rolldown
      // allows only this or `false` with `includeDependenciesRecursively: false`); set here, Rolldown stops warning
      // that it set it implicitly on every build.
      preserveEntrySignatures: 'allow-extension',
    },
    // Node parses less: a warm hook runs in about 130 ms minified against about 170 ms without.
    minify: true,
    outputOptions: {
      codeSplitting: {
        groups: [
          {
            // The shell parser and the kit's modules that only read a command with it, in one chunk off the hook path,
            // which a Bash call loads as one file with the rule or Policy that reads its command; left to the automatic
            // chunking, the modules the rules share split into a chunk each, every one a file more on a Bash call
            // (docs/bin.md, "A hook call loads only what answering it needs"). Their Effect dependencies stay in the chunks
            // the hook path already loads.
            includeDependenciesRecursively: false,
            name: 'shell-syntax',
            test: SHELL_SYNTAX_CHUNK,
          },
        ],
      },
    },
    platform: 'node',
  },
  test: {
    // `npm run test:coverage` fails below 90% of the lines, the branches or the functions of the package's src/, all of
    // it but the bin's entry modules below.
    coverage: {
      enabled: COVERAGE,
      // The bin's entry modules run only in the built bundle, which the bundled-bin tests spawn (`tests/app/cli.test.ts`,
      // `cli.startup.test.ts` and the other `tests/app/cli.*.test.ts`, through `tests/helpers/bundled-bin.ts`), and V8
      // counts no line of the source for them: `bin.ts` checks the environment and loads `cli.ts`, which runs the
      // program and ends the process through `process-exit.ts`. Left in, they read as untested at 0 %.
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
    // Every git the run spawns, the code under test's too, reads an empty global configuration of the run's own and no
    // system one (`tests/helpers/git-config-isolation.ts`); every bundled bin the run spawns keeps its compile cache in
    // a folder of the run's own (`tests/helpers/compile-cache-isolation.ts`); a bundled-bin test stops on a bundle that
    // is not built or older than its sources (`tests/helpers/bundle-freshness.ts`).
    globalSetup: ['tests/helpers/git-config-isolation.ts', 'tests/helpers/compile-cache-isolation.ts', 'tests/helpers/bundle-freshness.ts'],
    isolate: false,
    projects: [
      {
        extends: true,
        test: {
          exclude: [...configDefaults.exclude, ...TIMING_SUITES, ...LINT_RULE_SUITES],
          include: ['tests/**/*.test.ts'],
          name: 'suites',
        },
      },
      {
        extends: true,
        test: {
          // Oxlint's RuleTester reports every rule case through the global `describe` and `it`.
          globals: true,
          include: LINT_RULE_SUITES,
          name: 'lint-rules',
        },
      },
      {
        extends: true,
        test: {
          fileParallelism: false,
          include: TIMING_SUITES,
          name: 'timing',
          // Group 1 starts once group 0, the suites above, has ended.
          sequence: {
            groupOrder: 1,
          },
        },
      },
    ],
    restoreMocks: true,
    // A suite's report (the hook path's size, the warm hook's CPU time) prints on a passing run too, also where an agent
    // runs the tests and Vitest would otherwise print the console of failing tests only.
    silent: false,
    // Vitest's default of 5 s ends a test that waits for a background build of CodeGraph's index (`tests/helpers/fake-codegraph.ts`
    // and `build-logs.ts` wait up to 10 s, and name what they waited for when they give up) or that spawns the bundled bin
    // cold, as the first run on a developer machine does (an empty compile cache, a busy disk). 30 s keeps the helpers'
    // own messages first and lets a cold run finish; a hung test still ends.
    testTimeout: 30_000,
    unstubGlobals: true,
  },
});
