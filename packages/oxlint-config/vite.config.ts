import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

import { COVERAGE } from './src/app/coverage-run.ts';
import { STUDIO_LINT } from './src/app/studio-lint.ts';

/**
 * Where the preset's application rules do not fit this package: every module is lint tooling, which Oxlint loads
 * before any subpath import resolves, so the plugin's modules import their neighbours relatively.
 */
const TOOLING_EXEMPTIONS: NonNullable<OxlintConfig['overrides']>[number] = {
  files: ['src/**'],
  rules: {
    'eslint/no-console': 'off',
    'eslint/no-restricted-imports': 'off',
    // Oxlint loads a plugin as its module's default export.
    'import/no-default-export': 'off',
  },
};

/**
 * Vite loads every package's configuration outside any application runtime, so the one module the configurations
 * read the switch of a coverage run from (`COVERAGE` of `src/app/coverage-run.ts`) runs its `Config` read itself.
 */
const COVERAGE_RUN_EXEMPTIONS: NonNullable<OxlintConfig['overrides']>[number] = {
  files: ['src/app/coverage-run.ts'],
  rules: {
    'studio/no-detached-effect-run': 'off',
  },
};

/**
 * A rule's `messageId` names one of its messages in the lint plugin API, not an id of the domain.
 */
const MESSAGE_ID_EXEMPTIONS: NonNullable<OxlintConfig['overrides']>[number] = {
  files: ['src/app/lint/no-redundant-test-services.ts', 'src/shared/lib/banned-members.ts'],
  rules: {
    'studio/require-branded-ids': 'off',
  },
};

/**
 * `studio/no-editing-tools-copy` names the editing tools it looks for.
 */
const EDITING_TOOLS_EXEMPTIONS: NonNullable<OxlintConfig['overrides']>[number] = {
  files: ['src/app/lint/no-editing-tools-copy.ts'],
  rules: {
    'studio/no-editing-tools-copy': 'off',
  },
};

/**
 * The error of `package-resolution-failures.ts` wraps the error of a failed package resolution, and the failure of `lint-run-failures.ts` the error of a failed lint run: only the script's own run reports them, and they cross no wire.
 */
const FAILURE_CAUSE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']>[number] = {
  files: ['src/shared/lib/lint-run-failures.ts', 'src/shared/lib/package-resolution-failures.ts'],
  rules: {
    'studio/no-encoded-failure-cause': 'off',
  },
};

/**
 * `studio/package-layout`, `studio/declared-dependencies` and `studio/no-service-constructor-imports` (which reads the
 * module an import names) find a file's package by looking for a `package.json`
 * above it, read that manifest and check the files a test or an import names, which a rule does synchronously on every
 * linted file: Effect's `FileSystem` only runs inside an Effect, and its Node `access` is asynchronous, so
 * `Effect.runSync` cannot run it. `node:path` splits and joins with the platform's separators, which the paths Oxlint
 * hands the rule use; Effect's static `Path.layer` is POSIX-only, and providing `NodePath.layer` for each pure path call
 * would wrap plain string work in an Effect run. `studio/command-in-issuer-file` reads the component module beside a
 * commands module the same way. `node:module` lists the Node.js builtins that `declared-dependencies`
 * does not count as packages. The tests build their fixture paths the same way.
 */
const PACKAGE_FILE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']>[number] = {
  files: [
    'src/app/lint/command-in-issuer-file.ts',
    'src/app/lint/declared-dependencies.ts',
    'src/app/lint/package-layout.ts',
    'src/shared/lib/local-module.ts',
    'src/shared/lib/package-manifest.ts',
    'src/shared/lib/package-root.ts',
    'tests/app/lint/command-in-issuer-file.test.ts',
    'tests/app/lint/declared-dependencies.test.ts',
    'tests/app/lint/no-service-constructor-imports.test.ts',
    'tests/app/lint/package-layout.test.ts',
  ],
  rules: {
    'effecttsgo/node-builtin-import': 'off',
    'import/no-nodejs-modules': [
      'error',
      {
        allow: ['node:fs', 'node:module', 'node:path'],
      },
    ],
  },
};

/**
 * `@studio/oxlint-config` lints `@studio/effect-kit`, so it cannot depend on it: its tables stay annotated tables,
 * read through `Record.get<string, V>`, instead of a `LookupTable`. A table of functions keyed by name takes one of two
 * forms, since `Record<string, fn>` fails `studio/readonly-types` and a widened read fails
 * `studio/no-known-value-widening` unless the file is listed in `WIDENED_LOOKUP_EXEMPTIONS`:
 *
 * - a few names: `Match.value(name).pipe(Match.when('a', …), Match.when('b', …), Match.orElse(…))`, with no table;
 * - a table: an object annotated `{ readonly [Key in Name]: Handler }` read with `Record.get<string, Handler>(TABLE, name)`
 *   in a file added to `WIDENED_LOOKUP_EXEMPTIONS`, with `Handler` a named function type.
 */
const LOOKUP_TABLE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']>[number] = {
  files: ['src/**', 'tests/**'],
  rules: {
    'studio/prefer-lookup-table': 'off',
  },
};

/**
 * The files whose tables are read through `Record.get<string, V>` for the same reason.
 */
const WIDENED_LOOKUP_EXEMPTIONS: NonNullable<OxlintConfig['overrides']>[number] = {
  files: [
    'src/app/lint/effect-ui-test-file-kind.ts',
    'src/app/lint/no-array-length-comparison.ts',
    'src/app/lint/no-reduce-accumulator-copy.ts',
    'src/app/lint/prefer-chai-assert.ts',
    'src/app/lint/prefer-mutable-ref-step.ts',
    'src/app/lint/prefer-nullish-predicate.ts',
    'src/app/lint/prefer-number-step.ts',
    'src/shared/lib/effect-array-passes.ts',
    'src/shared/lib/effect-signatures.ts',
    'tests/shared/lib/effect-signatures.test.ts',
  ],
  rules: {
    'studio/no-known-value-widening': 'off',
  },
};

/**
 * `@studio/oxlint-config` lints `@studio/effect-kit` and so cannot depend on it: the CLI tests (through `toolRun` of
 * `tests/helpers/tool-run.ts`, or the root lint's own run) and `scripts/lint-run.ts` (which `scripts/lint-rule.ts` and `scripts/lint-fix.ts` run Oxlint through)
 * each need the exit code and both outputs of an Oxlint run (the script to print each run's standard error under its
 * package), so they spawn the process themselves and read both outputs to their end at once, as `runProcess` would.
 */
const EFFECT_KIT_CYCLE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']>[number] = {
  files: ['scripts/lint-run.ts', 'tests/app/check-wrapper.root-lint.test.ts', 'tests/helpers/tool-run.ts'],
  rules: {
    'studio/no-raw-child-process-spawn': 'off',
  },
};

/**
 * `check-wrapper.ts` runs while the configuration is evaluated, before Oxlint starts and outside any Effect: it reads
 * the process's command line and environment and throws, since the configuration cannot fail otherwise.
 */
const CHECK_WRAPPER_EXEMPTION: NonNullable<OxlintConfig['overrides']>[number] = {
  files: ['src/app/check-wrapper.ts'],
  rules: {
    'effecttsgo/process-env': 'off',
    'eslint/no-restricted-globals': 'off',
    'studio/no-throw': 'off',
  },
};

/**
 * A rule test holds the source it checks in a string, and a template literal's `${…}` in that source is what some rules
 * look for, so `no-template-curly-in-string` would report the fixtures themselves.
 */
const RULE_TEST_EXEMPTIONS: NonNullable<OxlintConfig['overrides']>[number] = {
  files: ['tests/app/lint/**'],
  rules: {
    'eslint/no-template-curly-in-string': 'off',
  },
};

export default defineConfig({
  lint: {
    ...STUDIO_LINT,
    // Generated by `npm run generate:effect-helpers`: a table of names, not code to read.
    ignorePatterns: ['src/shared/lib/effect-helper-names.ts'],
    overrides: [
      ...(STUDIO_LINT.overrides ?? []),
      TOOLING_EXEMPTIONS,
      COVERAGE_RUN_EXEMPTIONS,
      MESSAGE_ID_EXEMPTIONS,
      EDITING_TOOLS_EXEMPTIONS,
      FAILURE_CAUSE_EXEMPTIONS,
      PACKAGE_FILE_EXEMPTIONS,
      LOOKUP_TABLE_EXEMPTIONS,
      WIDENED_LOOKUP_EXEMPTIONS,
      EFFECT_KIT_CYCLE_EXEMPTIONS,
      CHECK_WRAPPER_EXEMPTION,
      RULE_TEST_EXEMPTIONS,
    ],
  },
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
    // Oxlint's RuleTester reports every rule case through the global `describe` and `it`; suites still import them explicitly.
    globals: true,
    include: ['tests/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    unstubGlobals: true,
  },
});
