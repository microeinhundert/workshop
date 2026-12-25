import { type Exemptions, packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { PRE_EFFECT_MODULE_RULES } from '@microeinhundert/oxlint-config/pre-effect-module';
import { defineConfig } from 'vite-plus';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: Exemptions = [
  {
    // The package's entries name each module once, so that a tool imports the foundation from
    // `@microeinhundert/kit-foundation` instead of from deep paths, so they are barrels by design. The
    // `./effect/platform-node` module is the curated list of `@effect/platform-node` modules a tool's own
    // `./effect/platform-node` subpath exposes.
    files: ['src/app/kit-foundation.ts', 'src/app/effect-platform-node.ts'],
    rules: {
      'oxc/no-barrel-file': 'off',
    },
  },
  {
    // A tool's bin runs these before it loads anything else, on whatever Node starts it, so they may not import Effect
    // or a module that does: they read Node's `process` global, reach `node:module` through `process.getBuiltinModule`
    // once the check has passed (an old Node fails to link a static import of an export it lacks before any code runs),
    // and use the language's own arrays, strings, numbers and comparisons. The kit launcher runs before any build of
    // the kit, from a copy in the kit's `bin/`, so it is held to the same rules.
    files: ['src/app/compile-cache.ts', 'src/app/load-failure.ts', 'src/app/supported-environment.ts', 'src/app/kit-launcher.mjs'],
    rules: PRE_EFFECT_MODULE_RULES,
  },
  {
    // A kit's command line ends its process once it has answered, also with 0, which Effect's `runMain` leaves to the
    // event loop: a configuration module that keeps a timer would otherwise hold the kit's caller. Only Node's
    // `process` ends a process, and importing `node:process` would read standard input when the module loads.
    files: ['src/app/process-exit.ts'],
    rules: {
      'no-restricted-properties': 'off',
    },
  },
  {
    // `causeProblem` reads more of an error than `thrownError` of effect-kit gives, its cause and its own fields, and
    // guards every look at it itself (`Option.liftThrowable`), so it answers for any value too.
    files: ['src/shared/model/cause-problem.ts'],
    rules: {
      'house/no-predicate-is-error': 'off',
    },
  },
  {
    // The code a process that ends of itself takes is a member of Node's `process`, which nothing but a write sets.
    files: ['src/app/ending-process.ts'],
    rules: {
      'house/no-mutation': 'off',
      'house/readonly-types': 'off',
      'no-param-reassign': 'off',
    },
  },
];

export default defineConfig(
  packageConfig({
    exemptions: PACKAGE_EXEMPTIONS,
    test: {
      // The kit launcher's tests ask for a Node.js too old for the kits, once, before the files load.
      globalSetup: ['tests/helpers/old-node-probe.ts'],
    },
  }),
);
