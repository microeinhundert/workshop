import { type Exemptions, houseLint } from '@microeinhundert/oxlint-config/package-config';
import { PERFORMANCE_KERNEL_RULES } from '@microeinhundert/oxlint-config/performance-kernel';
import { PRE_EFFECT_MODULE_RULES } from '@microeinhundert/oxlint-config/pre-effect-module';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { Record } from 'effect';
import { defineConfig } from 'vite-plus';

import manifest from './package.json' with { type: 'json' };
import { DECLARATIONS_TSCONFIG, PACKAGE_ENTRIES } from './tooling/pack/package-entries.ts';
import { OPTION_GRAMMAR_CHUNK, SHELL_SYNTAX_CHUNK } from './tooling/pack/shell-syntax-chunk.ts';
import { TEST_SETTINGS } from './tooling/test/test-settings.ts';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: Exemptions = [
  {
    // The coverage check and the instruction measurement run as local scripts, and an external call's or the keep-awake
    // command's failure goes back to the hook or command that made the call in the same process; none crosses a wire,
    // so their causes may encode.
    files: ['src/features/power/model/power-failures.ts', 'src/shared/model/protocol-failures.ts', 'tooling/coverage-matrix/coverage-matrix-failures.ts', 'tooling/instruction-count/measurement-failures.ts'],
    rules: {
      'house/no-encoded-failure-cause': 'off',
    },
  },
  {
    // The suite hands the classifier of `gh` command lines the words of a command to read; none is run.
    files: ['tests/features/github/model/gh-named-repository.test.ts'],
    rules: {
      'house/no-raw-git-command': 'off',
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
    // The case folding of the code an interpreter runs reads megabytes of text with one native replacement, whose
    // callback the string functions of `effect` do not take, and `HostPlatform` is the one place the kit reads Node's
    // `process` for the platform it runs on.
    files: ['src/shared/model/case-folding.ts'],
    rules: {
      'effecttsgo/prefer-effect-string': 'off',
      'eslint/no-restricted-properties': 'off',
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
    // The session state is refused when another user owns it, and Effect has no API for the user the process runs as.
    // It reads Node's `process` global rather than importing `node:process`, whose module facade reads every property
    // of `process`, standard input included, when the bin loads.
    files: ['src/features/session/api/state-entry.ts'],
    rules: {
      'no-restricted-properties': 'off',
    },
  },
  {
    // The `/effect` exports are the pinned Effect itself, all of it, so that a custom policy has every module of the
    // copy the bin runs on. Its cost is paid once, in `vp pack`, which bundles the modules into shared chunks: nothing
    // loads the barrel's modules one by one.
    files: ['src/app/effect.ts', 'src/app/effect-cli.ts', 'src/app/effect-platform-node.ts', 'src/app/effect-process.ts', 'src/app/effect-testing.ts'],
    rules: {
      'oxc/no-barrel-file': 'off',
    },
  },
  {
    // The bin checks the platform and Node version before it loads anything else, on whatever Node starts it, so
    // neither it nor its check may import Effect or a module that does: they read Node's `process` global and use the
    // language's own arrays, strings, numbers and comparisons. Only once the check has passed does the bin turn on
    // Node's compile cache and registers its resolution of the bundle's chunks (`bundle-resolution.ts`), which only
    // `node:module` offers, through `process.getBuiltinModule`, since an old Node fails to link a static import of an
    // export it lacks before any code runs.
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
      'eslint/no-restricted-properties': 'off',
      'house/no-mutation': 'off',
    },
  },
  {
    // A timing test reads the CPU time of its own thread, which only Node's `process` reports and which, unlike the
    // time a piece of code takes, does not grow while other processes wait for the machine (#1356).
    files: ['tests/helpers/thread-cpu-time.ts'],
    rules: {
      'eslint/no-restricted-properties': 'off',
    },
  },
  {
    // The `harness-kit` command npm links is a committed stand-in for the bundled bin, since `npm ci` links executables
    // before the `prepare` script builds `dist/`: it may import nothing but a Node builtin, which exists before the
    // install, and runs on whatever Node starts it, so it and the kit launcher beside it are held to the same rules as
    // the bin's own check.
    files: ['bin/harness-kit.mjs', 'bin/kit-launcher.mjs'],
    rules: PRE_EFFECT_MODULE_RULES,
  },
  {
    // A script a test spawns as a process of its own (`tests/fixtures/spawned/`, in
    // projects/harness-kit/packages/harness-kit/AGENTS.md#testing) is plain Node, not module code of the kit: it
    // imports nothing of the kit or of Effect, so that what it runs, and what a test measures it by, is only the
    // language and Node, and it is held to the same rules as the bin's own check.
    files: ['tests/fixtures/spawned/*.mjs'],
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
    // The parser reads a line in one synchronous step that no fiber can interrupt, so its deadline is a question it
    // asks on the way (`makeMeter`), answered outside any effect by the clock the reading was given: by its monotonic
    // reading, never the time of day, which no deadline is measured by. The deadline itself is a constant, finite.
    files: ['src/features/worktree/lib/reading-meter.ts'],
    rules: {
      'house/no-unsafe-effect-apis': [
        'error',
        {
          allow: ['.monotonicTimeNanosUnsafe', 'Duration.toNanosUnsafe'],
        },
      ],
    },
  },
  {
    // The scan of the code an interpreter runs for a protected path reads up to megabytes of text a character at a time
    // under a Policy's timeout: a state machine over typed buffers it fills in place, with loops, one code unit at a
    // time, that no function of `Array` can match in cost (measured: the immutable form read 0.35 µs per character and
    // glob element, 4 MiB took seconds). Only this file holds the buffers, and its steps stay short so that the fiber
    // that runs them gives way between steps (`code-matcher.ts`).
    files: ['src/features/paths/model/code-scan.ts', 'src/features/paths/model/code-automaton.ts'],
    rules: {
      ...PERFORMANCE_KERNEL_RULES,
      'eslint/no-restricted-properties': 'off',
      'unicorn/no-unreadable-array-destructuring': 'off',
      'unicorn/prefer-code-point': 'off',
    },
  },
];

/**
 * The packages the declarations may import: the manifest's dependencies, Effect and `@effect/platform-node`, whose
 * types they name. The bundle imports none, since it carries every package.
 */
const RUNTIME_DEPENDENCIES = Record.keys(manifest.dependencies);

/**
 * The lint configuration for this package: the shared preset of `@microeinhundert/oxlint-config` with its house rules,
 * the kit's own plugin and this package's exemptions.
 */
const PACKAGE_LINT = houseLint(PACKAGE_EXEMPTIONS, {
  ...HOUSE_PRESET,
  jsPlugins: [...(HOUSE_PRESET.jsPlugins ?? []), './tooling/lint/harness-kit-plugin.ts'],
});

export default defineConfig({
  lint: PACKAGE_LINT,
  pack: {
    // The shell parser's chunk boundary (what must stay out of the hook path, and what to do when a check names it) is
    // described in `tooling/pack/shell-syntax-chunk.ts` (`BOUNDARY_ADVICE`).
    //
    // Every entry in one run: Effect and the kit go into chunks the entries share, so a configuration that imports
    // `@microeinhundert/harness-kit/effect` loads the copy the bin already loaded. Dependencies are bundled too, since
    // loading Effect unbundled from node_modules alone takes longer than a hook's startup budget, and so are the
    // workspace packages the kit uses (`@microeinhundert/harness-kit-shell-syntax`, `@microeinhundert/effect-kit`,
    // `@microeinhundert/git`, `@microeinhundert/kit-foundation`, `@microeinhundert/workspaces`), which are not
    // published.
    deps: {
      alwaysBundle: [/.*/u],
      // The declarations carry the types of the workspace packages too, as `vp pack` does for every devDependency
      // without being told, and name Effect's by import: Effect and `@effect/platform-node` are the published package's
      // dependencies for their types alone, at the versions the bundle is built with. `onlyImport` fails the build
      // where the bundle or a declaration would import any package but a dependency.
      dts: {
        neverBundle: [/^effect(?:\/|$)/u, /^@effect\//u],
      },
      onlyBundle: false,
      onlyImport: RUNTIME_DEPENDENCIES,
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
            // (projects/harness-kit/packages/harness-kit/docs/bin.md#a-hook-call-loads-only-what-answering-it-needs).
            // Their Effect dependencies stay in the chunks the hook path already loads.
            includeDependenciesRecursively: false,
            name: 'shell-syntax',
            test: SHELL_SYNTAX_CHUNK,
          },
          {
            // The parser's option grammar, a leaf both the hook path and the shell parser's chunk import: left to the
            // automatic chunking it lands in a chunk that imports the shell parser's, which imports it back.
            includeDependenciesRecursively: false,
            name: 'option-grammar',
            test: OPTION_GRAMMAR_CHUNK,
          },
        ],
      },
    },
    platform: 'node',
  },
  test: TEST_SETTINGS,
});
