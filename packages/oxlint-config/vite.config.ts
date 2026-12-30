import { defineConfig } from 'vite-plus';

import { type Exemptions, packageConfig } from './src/app/package-config.ts';

/**
 * Where the preset's application rules do not fit this package: every module is lint tooling, which Oxlint loads
 * before any subpath import resolves, so the plugin's modules import their neighbours relatively.
 */
const TOOLING_EXEMPTIONS: Exemptions[number] = {
  files: ['src/**'],
  rules: {
    'eslint/no-restricted-imports': 'off',
    // Oxlint loads a plugin as its module's default export.
    'import/no-default-export': 'off',
  },
};

/**
 * Vite loads every package's configuration outside any application runtime, so the one module the configurations
 * read the switch of a coverage run from (`COVERAGE` of `src/app/coverage-run.ts`) runs its `Config` read itself.
 */
const COVERAGE_RUN_EXEMPTIONS: Exemptions[number] = {
  files: ['src/app/coverage-run.ts'],
  rules: {
    'house/no-detached-effect-run': 'off',
  },
};

/**
 * The package lints with the `effect-tsgo` wrapper through processes it stops with their
 * own grace, and its tests and commands start processes the same way: effect-kit, where
 * the grace constants live, lints with this package and so cannot be imported by it.
 */
const GRACE_EXEMPTIONS: Exemptions[number] = {
  files: ['src/app/cli/lint-run.ts', 'src/features/lint-runs/lib/package-lint.ts', 'tests/**'],
  rules: {
    'house/require-process-grace-constant': 'off',
  },
};

/**
 * A rule's `messageId` names one of its messages in the lint plugin API, not an id of the domain.
 */
const MESSAGE_ID_EXEMPTIONS: Exemptions[number] = {
  files: ['src/app/lint/no-redundant-test-services.ts', 'src/shared/lib/banned-members.ts'],
  rules: {
    'house/require-branded-ids': 'off',
  },
};

/**
 * The error of `package-resolution-failures.ts` wraps the error of a failed
 * package resolution, and the failure of `lint-run-failures.ts` the error of a
 * failed lint run: only the script's own run reports them, and they cross no wire.
 */
const FAILURE_CAUSE_EXEMPTIONS: Exemptions[number] = {
  files: ['src/features/helper-tables/lib/package-resolution-failures.ts', 'src/features/lint-runs/lib/lint-run-failures.ts'],
  rules: {
    'house/no-encoded-failure-cause': 'off',
  },
};

/**
 * `@microeinhundert/oxlint-config` lints `@microeinhundert/effect-kit`, whose `thrownError` answers for a value that
 * refuses to be looked at, and so cannot depend on it. What these modules ask is an error was thrown by the rules of
 * the plugins (`guarded-rule.ts`) or is what a lint run failed with (`lint-run-failures.ts`), never such a value.
 */
const THROWN_ERROR_EXEMPTIONS: Exemptions[number] = {
  files: ['src/features/lint-runs/lib/lint-run-failures.ts', 'src/shared/lib/guarded-rule.ts'],
  rules: {
    'house/no-predicate-is-error': 'off',
  },
};

/**
 * `@microeinhundert/oxlint-config` lints `@microeinhundert/effect-kit` and so cannot import its `isJsonObject`: what
 * reads the `exports` of a package's manifest keeps a guard of its own.
 */
const JSON_GUARD_EXEMPTIONS: Exemptions[number] = {
  files: ['src/shared/lib/package-manifest.ts'],
  rules: {
    'house/prefer-json-guard': 'off',
  },
};

/**
 * `house/package-layout`, `house/declared-dependencies` and `house/no-service-constructor-imports` (which reads the
 * module an import names) find a file's package by looking for a `package.json` above it, read that manifest and check
 * the files a test or an import names, which a rule does synchronously on every linted file: Effect's `FileSystem` only
 * runs inside an Effect, and its Node `access` is asynchronous, so `Effect.runSync` cannot run it. `node:path` splits
 * and joins with the platform's separators, which the paths Oxlint hands the rule use; Effect's static `Path.layer` is
 * POSIX-only, and providing `NodePath.layer` for each pure path call would wrap plain string work in an Effect run.
 * `house/package-layout` finds the module a misfiled test is named after (`src/shared/lib/mirrored-tests.ts`) by
 * listing the package's source folders. `node:module` lists the Node.js builtins that `declared-dependencies` does not
 * count as packages. `src/shared/lib/rule-tester.ts` reads the module of the house rule it tests, to check the Effect
 * members the module names. The tests build their fixture paths the same way.
 */
const PACKAGE_FILE_EXEMPTIONS: Exemptions[number] = {
  files: [
    'src/app/lint/declared-dependencies.ts',
    'src/app/lint/no-re-export.ts',
    'src/app/lint/package-layout.ts',
    'src/shared/lib/local-module.ts',
    'src/shared/lib/mirrored-tests.ts',
    'src/shared/lib/package-manifest.ts',
    'src/shared/lib/package-root.ts',
    'src/shared/lib/rule-tester.ts',
    'tests/app/lint/declared-dependencies.test.ts',
    'tests/app/lint/no-re-export.test.ts',
    'tests/app/lint/no-service-constructor-imports.test.ts',
    'tests/app/lint/package-layout.test.ts',
    'tests/shared/lib/mirrored-tests.test.ts',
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
 * The modules that find the unresolved names in a relayed report of Oxlint and count its
 * problems read it without its colours through `node:util`'s `stripVTControlCharacters`,
 * which Effect has no counterpart of, as browser-tests' spec outcomes do.
 */
const TERMINAL_TEXT_EXEMPTIONS: Exemptions[number] = {
  files: ['src/features/lint-runs/lib/problem-count.ts', 'src/features/lint-runs/lib/unresolved-names.ts'],
  rules: {
    'import/no-nodejs-modules': [
      'error',
      {
        allow: ['node:util'],
      },
    ],
  },
};

/**
 * The modules that read Effect's modules by the names a rule quotes (`Effect.timeoutTo`) or a case of its suite uses
 * import `effect` and its subpaths as namespaces, since a named import cannot be looked up by a name read at run time.
 */
const NAMESPACE_IMPORT_EXEMPTIONS: Exemptions[number] = {
  files: ['src/shared/lib/effect/case-imports.ts', 'src/shared/lib/effect/effect-member-names.ts'],
  rules: {
    'import/no-namespace': 'off',
  },
};

/**
 * The module that looks a member up in one of those namespaces by a name read at
 * run time, which `import/namespace` cannot check against the module's exports.
 */
const NAMESPACE_LOOKUP_EXEMPTIONS: Exemptions[number] = {
  files: ['src/shared/lib/effect/effect-member-names.ts'],
  rules: {
    'import/namespace': 'off',
  },
};

/**
 * The module that tells a name of Effect from one of the language in a case of a rule's suite, and the test that
 * compares Effect's exports with the globals, look names up in the global object, so they take that object whole.
 */
const GLOBAL_NAMES_EXEMPTION: Exemptions[number] = {
  files: ['src/shared/lib/effect/case-imports.ts', 'tests/shared/model/effect-constructors.test.ts'],
  rules: {
    'house/no-global-this': 'off',
  },
};

/**
 * The suites of the rules, whose cases hold the code a rule refuses as text.
 */
const RULE_CASES_EXEMPTION: Exemptions[number] = {
  files: ['tests/**/*.test.ts'],
  rules: {
    'house/no-global-this': 'off',
  },
};

/**
 * `@microeinhundert/oxlint-config` lints `@microeinhundert/effect-kit`, so it cannot depend on it: its tables stay
 * annotated tables, read through `Record.get<string, V>`, instead of a `LookupTable`. A table of functions keyed by
 * name takes one of two forms, since `Record<string, fn>` fails `house/readonly-types` and a widened read fails
 * `house/no-known-value-widening` unless the file is listed in `WIDENED_LOOKUP_EXEMPTIONS`:
 *
 * - a few names: `Match.value(name).pipe(Match.when('a', …), Match.when('b', …), Match.orElse(…))`, with no table;
 * - a table: an object annotated `{ readonly [Key in Name]: Handler }`
 *   read with `Record.get<string, Handler>(TABLE, name)` in a file added
 *   to `WIDENED_LOOKUP_EXEMPTIONS`, with `Handler` a named function type.
 */
const LOOKUP_TABLE_EXEMPTIONS: Exemptions[number] = {
  files: ['src/**', 'tests/**'],
  rules: {
    'house/prefer-lookup-table': 'off',
  },
};

/**
 * The files whose tables are read through `Record.get<string, V>` for the same reason.
 */
const WIDENED_LOOKUP_EXEMPTIONS: Exemptions[number] = {
  files: [
    'src/app/lint/no-array-length-comparison.ts',
    'src/app/lint/no-reduce-accumulator-copy.ts',
    'src/app/lint/prefer-chai-assert.ts',
    'src/app/lint/prefer-mutable-ref-step.ts',
    'src/app/lint/prefer-nullish-predicate.ts',
    'src/app/lint/prefer-number-step.ts',
    'src/app/lint/no-array-filter-map.ts',
    'src/features/helper-tables/lib/effect-signatures.ts',
    'tests/features/helper-tables/lib/effect-signatures.test.ts',
  ],
  rules: {
    'house/no-known-value-widening': 'off',
  },
};

/**
 * `@microeinhundert/oxlint-config` lints `@microeinhundert/effect-kit` and so cannot depend on it: the CLI tests
 * (through `toolRun` of `tests/helpers/tool-run.ts`, or the root lint's own run) and `src/app/cli/lint-run.ts` (which
 * the tasks of `src/app/cli/lint-rule.ts` and `src/app/cli/lint-fix.ts` run Oxlint through) each
 * need the exit code and both outputs of an Oxlint run (the script to print each run's standard error under its
 * package), so they spawn the process themselves and read both outputs to their end at once, as `runProcess` would.
 * The `house-lint` bin (`src/features/lint-runs/lib/package-lint.ts`) needs the exit code with the report it relays,
 * so it spawns Oxlint the same way and reads its standard output to the end, its standard error passed through.
 */
const EFFECT_KIT_CYCLE_EXEMPTIONS: Exemptions[number] = {
  files: ['src/app/cli/lint-run.ts', 'src/features/lint-runs/lib/package-lint.ts', 'tests/app/check-wrapper.root-lint.test.ts', 'tests/helpers/tool-run.ts'],
  rules: {
    'house/no-raw-child-process-spawn': 'off',
  },
};

/**
 * `@microeinhundert/oxlint-config` lints `@microeinhundert/git` and so cannot depend on
 * it: the suite that reads every tracked stylesheet lists them with a git of its own.
 */
const GIT_CYCLE_EXEMPTIONS: Exemptions[number] = {
  files: ['tests/shared/lib/stylesheet-comments.workspace.test.ts'],
  rules: {
    'house/no-raw-git-command': 'off',
  },
};

/**
 * `check-wrapper.ts` runs while the configuration is evaluated, before Oxlint starts and outside any Effect: it reads
 * the process's command line and environment and throws, since the configuration cannot fail otherwise.
 */
const CHECK_WRAPPER_EXEMPTION: Exemptions[number] = {
  files: ['src/app/check-wrapper.ts'],
  rules: {
    'effecttsgo/process-env': 'off',
    'eslint/no-restricted-globals': 'off',
    'house/no-throw': 'off',
  },
};

/**
 * `rulePlugin` is the one place a plugin is assembled from `definePlugin`.
 */
const RULE_PLUGIN_EXEMPTION: Exemptions[number] = {
  files: ['src/shared/lib/rule-plugin.ts'],
  rules: {
    'house/no-define-plugin': 'off',
  },
};

/**
 * A rule test holds the source it checks in a string, and a template literal's `${…}` in that source is what some rules
 * look for, so `no-template-curly-in-string` would report the fixtures themselves.
 */
const RULE_TEST_EXEMPTIONS: Exemptions[number] = {
  files: ['tests/app/lint/**'],
  rules: {
    'eslint/no-template-curly-in-string': 'off',
  },
};

/**
 * What names vendors here is about code, and is no vendor's code: a rule and its messages name the tool whose misuse
 * the rule reports (Playwright, GitHub's `gh`), `vendors.ts` is the list `house/vendor-module-name` reads, and
 * `effect-packages.ts` lists Effect's own packages, one of which is named for Anthropic.
 */
const VENDOR_NAME_EXEMPTIONS: Exemptions[number] = {
  files: ['src/app/lint/**', 'src/shared/lib/effect/effect-packages.ts', 'src/shared/model/vendors.ts'],
  rules: {
    'house/vendor-module-name': 'off',
  },
};

export default defineConfig(
  packageConfig({
    exemptions: [
      TOOLING_EXEMPTIONS,
      VENDOR_NAME_EXEMPTIONS,
      COVERAGE_RUN_EXEMPTIONS,
      GRACE_EXEMPTIONS,
      MESSAGE_ID_EXEMPTIONS,
      FAILURE_CAUSE_EXEMPTIONS,
      THROWN_ERROR_EXEMPTIONS,
      JSON_GUARD_EXEMPTIONS,
      PACKAGE_FILE_EXEMPTIONS,
      TERMINAL_TEXT_EXEMPTIONS,
      NAMESPACE_IMPORT_EXEMPTIONS,
      NAMESPACE_LOOKUP_EXEMPTIONS,
      GLOBAL_NAMES_EXEMPTION,
      RULE_CASES_EXEMPTION,
      RULE_PLUGIN_EXEMPTION,
      LOOKUP_TABLE_EXEMPTIONS,
      WIDENED_LOOKUP_EXEMPTIONS,
      EFFECT_KIT_CYCLE_EXEMPTIONS,
      GIT_CYCLE_EXEMPTIONS,
      CHECK_WRAPPER_EXEMPTION,
      RULE_TEST_EXEMPTIONS,
    ],
    // Generated by `npm run generate:effect-helpers`: a table of names, not code to read.
    ignorePatterns: ['src/shared/lib/effect/effect-helper-names.ts'],
    // Oxlint's RuleTester reports every rule case through the global
    // `describe` and `it`; suites still import them explicitly.
    test: {
      globals: true,
    },
  }),
);
