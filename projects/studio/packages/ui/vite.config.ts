import { NodeServices } from '@effect/platform-node';
import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { withRulePlugins } from '@microeinhundert/oxlint-config/rule-plugins';
import { STUDIO_RULES } from '@microeinhundert/studio-lint-rules/rules';
import { studioBuildPreset } from '@microeinhundert/studio-vite-plugins/studio-build-preset';
import { executableOptions, installedChromium } from '@microeinhundert/test-kit/features/browsers/lib/installed-chromium.ts';
import { Effect } from 'effect';
import { chromium } from 'playwright';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';
import { playwright } from 'vite-plus/test/browser-playwright';
import { configDefaults } from 'vite-plus/test/config';

/**
 * The house preset with the Studio's own rules.
 */
const PRESET_WITH_STUDIO_RULES = withRulePlugins(HOUSE_PRESET, [STUDIO_RULES]);

/**
 * The UI kit's Oxlint configuration: the Studio's shared preset and the kit's architecture rule (the `ui` plugin in
 * `tooling/lint/`). The generated class-name typings are not linted.
 */
const UI_LINT: OxlintConfig = {
  ...PRESET_WITH_STUDIO_RULES,
  ignorePatterns: ['src/**/*.module.css.d.ts'],
  jsPlugins: [...(PRESET_WITH_STUDIO_RULES.jsPlugins ?? []), './tooling/lint/ui-plugin.ts'],
  overrides: [
    ...(PRESET_WITH_STUDIO_RULES.overrides ?? []),
    {
      // Vite runs its configuration file outside any application runtime; it resolves the Chromium to launch.
      files: ['vite.config.ts'],
      rules: {
        'house/no-detached-effect-run': 'off',
      },
    },
    {
      // A DOM listener or a resize observer offers to its stream's queue during the event's dispatch, outside the
      // stream's fiber, as `Stream.fromEventListener` does (`reportEach`, `boxWidths`).
      files: ['src/shared/lib/event-streams.ts', 'src/shared/lib/box-widths.ts'],
      rules: {
        'house/no-unsafe-effect-apis': [
          'error',
          {
            allow: ['Queue.offerUnsafe'],
          },
        ],
      },
    },
    {
      // The animation double of the exit test stops the leaving fiber the moment `animate` runs, inside the exit's
      // uninterruptible acquire, where waiting on the fiber never ends.
      files: ['tests/shared/ui/motion/motion.cut-short.test.ts'],
      rules: {
        'house/no-unsafe-effect-apis': [
          'error',
          {
            allow: ['.interruptUnsafe'],
          },
        ],
      },
    },
    {
      // The kit's primitives and their event and gesture streams are where the DOM is read, so components need not.
      files: ['src/shared/ui/**', 'src/shared/lib/**'],
      rules: {
        'house/no-dom-outside-primitives': 'off',
      },
    },
    {
      // The Web Animation double marks its finished promise as handled, as a real animation does when it cancels; a
      // Promise has no other way to say so.
      files: ['tests/helpers/recording-element.ts'],
      rules: {
        'house/no-try-catch-in-tests': 'off',
      },
    },
  ],
  rules: {
    ...PRESET_WITH_STUDIO_RULES.rules,
    'ui/hexagonal-architecture': 'error',
  },
};

/**
 * The suites that run in a real browser rather than in happy-dom, because they need what happy-dom does not have: the
 * popover API that the kit's dialogs and drawers open in, real focus and layout, and default actions a listener can
 * cancel, such as following a link. Each mirrors its module in `tests/` as `<name>.test.ts`, or as
 * `<name>.<aspect>.test.ts` for one aspect of it; list it here to move it.
 */
const BROWSER_SUITES = [
  'tests/shared/ui/alert-modal/alert-modal.nested.test.ts',
  'tests/shared/ui/alert-modal/alert-modal.test.ts',
  'tests/shared/ui/justified-virtual-grid/justified-virtual-grid.browser.test.ts',
  'tests/shared/ui/modal/modal.select.test.ts',
  'tests/shared/ui/modal/modal.test.ts',
  'tests/shared/ui/sheet/sheet.deferral.test.ts',
  'tests/shared/ui/sheet/sheet.test.ts',
  'tests/shared/ui/snap-strip/follow-slides.test.ts',
  'tests/shared/ui/virtual-grid/focus-cell.test.ts',
];

/**
 * The preinstalled Chromium the browser suites run in: Playwright's own launch, or the build `installedChromium` finds
 * installed where a cloud image ships an older one than the pinned Playwright wants.
 */
const CHROMIUM = playwright({
  launchOptions: {
    ...executableOptions(await installedChromium(chromium.executablePath()).pipe(Effect.provide(NodeServices.layer), Effect.runPromise)),
    headless: true,
  },
});

/**
 * The CSS options and the CSS modules plugin every Studio build shares, so the primitives render the class names of the
 * deployed build.
 */
const STUDIO_BUILD = studioBuildPreset();

export default defineConfig({
  css: STUDIO_BUILD.css,
  lint: UI_LINT,
  plugins: [...STUDIO_BUILD.plugins],
  test: {
    // `npm run test:coverage` fails below 90% of the lines, the branches or the functions of the package's src/, all of
    // it.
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
    // Primitives render with the scoped class names of the deployed build.
    css: {
      include: [/\.module\.css$/u],
      modules: {
        classNameStrategy: 'scoped',
      },
    },
    projects: [
      {
        extends: true,
        test: {
          exclude: [...configDefaults.exclude, ...BROWSER_SUITES],
          include: ['tests/**/*.test.ts'],
          // Test files of one worker share a module graph; a test keeps its state in its own scope or resets it.
          isolate: false,
          name: 'node',
        },
      },
      {
        extends: true,
        // Bundled before the run starts, since Vite reloads the page when it finds a dependency to bundle mid-run.
        optimizeDeps: {
          include: ['axe-core'],
        },
        test: {
          browser: {
            enabled: true,
            headless: true,
            instances: [
              {
                browser: 'chromium',
              },
            ],
            provider: CHROMIUM,
            screenshotFailures: false,
          },
          include: BROWSER_SUITES,
          name: 'browser',
        },
      },
    ],
    restoreMocks: true,
    unstubGlobals: true,
  },
});
