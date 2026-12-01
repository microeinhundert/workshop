import { STUDIO_LINT } from '@studio/oxlint-config/preset';
import { STUDIO_CSS, studioCssModules } from '@studio/vite-plugins/css-modules';
import { Config, Effect } from 'effect';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';
import { playwright } from 'vite-plus/test/browser-playwright';
import { configDefaults } from 'vite-plus/test/config';

/**
 * The UI kit's Oxlint configuration: the Studio's shared preset and the kit's architecture rule (the `ui` plugin in
 * `tooling/lint/`). The generated class-name typings are not linted.
 */
const UI_LINT: OxlintConfig = {
  ...STUDIO_LINT,
  ignorePatterns: ['src/**/*.module.css.d.ts'],
  jsPlugins: [...(STUDIO_LINT.jsPlugins ?? []), './tooling/lint/ui-plugin.ts'],
  overrides: [
    ...(STUDIO_LINT.overrides ?? []),
    {
      // A DOM listener or a resize observer offers to its stream's queue during the event's dispatch, outside the
      // stream's fiber, as `Stream.fromEventListener` does (`reportEach`, `boxWidths`).
      files: ['src/shared/lib/event-streams.ts', 'src/shared/lib/box-widths.ts'],
      rules: {
        'studio/no-unsafe-effect-apis': [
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
        'studio/no-unsafe-effect-apis': [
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
        'studio/no-dom-outside-primitives': 'off',
      },
    },
    {
      // The Web Animation double marks its finished promise as handled, as a real animation does when it cancels; a
      // Promise has no other way to say so.
      files: ['tests/helpers/recording-element.ts'],
      rules: {
        'studio/no-try-catch-in-tests': 'off',
      },
    },
  ],
  rules: {
    ...STUDIO_LINT.rules,
    'ui/hexagonal-architecture': 'error',
  },
};

/**
 * The suites that run in a real browser rather than in happy-dom, because they need what happy-dom does not have: the
 * popover API that the kit's dialogs and drawers open in, real focus and layout, and default actions a listener can
 * cancel, such as following a link. Each mirrors its module in `tests/` as `<name>.test.ts`, or as `<name>.<aspect>.test.ts`
 * for one aspect of it; list it here to move it.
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
 * The preinstalled Chromium the browser suites run in, which Playwright finds under `PLAYWRIGHT_BROWSERS_PATH`.
 */
const CHROMIUM = playwright({
  launchOptions: {
    headless: true,
  },
});

/**
 * Whether this is the test run of `npm run test:coverage`, which sets `STUDIO_COVERAGE`; read as `Config.Boolean`. It
 * turns the coverage on here, so the script passes Vitest no flag and arguments after `npm run test:coverage --` (`run`,
 * files, `--coverage.include`) read as they would after `vp test`.
 */
const COVERAGE = Config.Boolean('STUDIO_COVERAGE').pipe(Config.withDefault(false), Effect.runSync);

export default defineConfig({
  css: STUDIO_CSS,
  lint: UI_LINT,
  plugins: [studioCssModules()],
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
