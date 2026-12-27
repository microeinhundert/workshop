import { type Exemptions, HOUSE_COVERAGE, packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { PRE_EFFECT_MODULE_RULES } from '@microeinhundert/oxlint-config/pre-effect-module';
import { Record } from 'effect';
import { defineConfig } from 'vite-plus';

import manifest from './package.json' with { type: 'json' };

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: Exemptions = [
  {
    // The bin checks the platform and Node version before it loads anything else, on whatever Node starts it, so it may
    // not import Effect or a module that does; the committed stand-in that npm links before the build, and the kit
    // launcher it runs, are held to the same rules.
    files: ['src/app/bin.ts', 'src/app/supported-environment.ts', 'bin/workspace-checks.mjs', 'bin/kit-launcher.mjs'],
    rules: PRE_EFFECT_MODULE_RULES,
  },
  {
    // The library's entry modules re-export what the package offers, each named once, as every kit's do.
    files: ['src/app/workspace-checks.ts', 'src/app/testing.ts', 'src/app/effect.ts', 'src/app/effect-cli.ts', 'src/app/effect-encoding.ts', 'src/app/effect-platform-node.ts', 'src/app/effect-process.ts', 'src/app/effect-testing.ts'],
    rules: {
      'oxc/no-barrel-file': 'off',
    },
  },
  {
    // The Check compares the servers Claude Code is given with those Codex is given, so it names both files.
    files: ['src/features/agents/lib/mcp-parity.ts'],
    rules: {
      'house/vendor-module-name': 'off',
    },
  },
  {
    // Holds the reader of Claude Code's file and the one of Codex's in one module; it waits for its split (#3021).
    files: ['src/features/agents/lib/mcp-servers.ts'],
    rules: {
      'house/vendor-module-name': 'off',
    },
  },
];

/**
 * The packages the bundle and its declarations may import: the manifest's dependencies, Effect and
 * `@effect/platform-node`. Every other package, the unpublished workspace packages included, is bundled.
 */
const RUNTIME_DEPENDENCIES = Record.keys(manifest.dependencies);

export default defineConfig(
  packageConfig({
    exemptions: PACKAGE_EXEMPTIONS,
    pack: {
      // Every entry in one run, so the entries share the bundle's chunks; Effect and `@effect/platform-node` stay
      // dependencies, so a Check that imports Effect from `./effect` gets the copy the bin loaded. The workspace
      // packages are devDependencies, which `vp pack` bundles, code and declarations, without being told; `onlyImport`
      // fails the build where the bundle or a declaration would import any package but a dependency.
      deps: {
        onlyImport: RUNTIME_DEPENDENCIES,
      },
      // Each entry's declarations beside its bundle (`<name>.d.mts`), emitted from `tsconfig.declarations.json`, whose
      // program is `src/` alone.
      dts: {
        tsconfig: 'tsconfig.declarations.json',
      },
      entry: {
        cli: 'src/app/bin.ts',
        effect: 'src/app/effect.ts',
        'effect/cli': 'src/app/effect-cli.ts',
        'effect/encoding': 'src/app/effect-encoding.ts',
        'effect/platform-node': 'src/app/effect-platform-node.ts',
        'effect/process': 'src/app/effect-process.ts',
        'effect/testing': 'src/app/effect-testing.ts',
        testing: 'src/app/testing.ts',
        'workspace-checks': 'src/app/workspace-checks.ts',
      },
      format: 'esm',
      platform: 'node',
    },
    test: {
      // The bin's entry modules run only in the bin (`tests/app/cli.test.ts` runs it).
      coverage: {
        ...HOUSE_COVERAGE,
        exclude: ['src/app/bin.ts', 'src/app/cli.ts'],
      },
      // Hands the tests what is wrong with the bundle, so a run without the `pretest` build stops on a stale `dist/`.
      globalSetup: ['tests/helpers/bundle-freshness.ts', 'tests/helpers/compile-cache-isolation.ts'],
      // The bin's suites start the bundled bin and each Check's suite makes git repositories, which takes seconds while
      // a workspace-wide run loads the machine.
      testTimeout: 30_000,
    },
  }),
);
