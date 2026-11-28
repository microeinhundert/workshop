import { STUDIO_LINT } from '@studio/oxlint-config/preset';
import { STUDIO_CSS, studioCssModules } from '@studio/vite-plugins/css-modules';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';
import { playwright } from 'vite-plus/test/browser-playwright';
import { configDefaults } from 'vite-plus/test/config';

/**
 * Where a house rule does not apply in the UI kit, with its reason.
 */
const UI_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // The browser has no application runtime: component programs start the page's effects.
    files: ['src/lib/component-programs.ts'],
    rules: {
      'studio/no-detached-effect-run': 'off',
    },
  },
  {
    // Only Node's own `getEventListeners` tells how many listeners a signal holds, which this suite states.
    files: ['tests/lib/component-atoms.removal.test.ts'],
    rules: {
      'effecttsgo/node-builtin-import': 'off',
      'import/no-nodejs-modules': [
        'error',
        {
          allow: ['node:events'],
        },
      ],
    },
  },
];

/**
 * The UI kit's Oxlint configuration: the Studio's shared preset, the kit's architecture rule (the `ui` plugin in
 * `tooling/lint/`) and its exemptions. The generated class-name typings are not linted.
 */
const UI_LINT: OxlintConfig = {
  ...STUDIO_LINT,
  ignorePatterns: ['src/**/*.module.css.d.ts'],
  jsPlugins: [...(STUDIO_LINT.jsPlugins ?? []), './tooling/lint/ui-plugin.ts'],
  overrides: [...(STUDIO_LINT.overrides ?? []), ...UI_EXEMPTIONS],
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
  'tests/primitives/alert-modal/alert-modal.nested.test.ts',
  'tests/primitives/alert-modal/alert-modal.test.ts',
  'tests/primitives/modal/modal.test.ts',
  'tests/primitives/sheet/sheet.deferral.test.ts',
  'tests/primitives/sheet/sheet.test.ts',
  'tests/primitives/snap-strip/follow-slides.test.ts',
];

/**
 * The preinstalled Chromium the browser suites run in, which Playwright finds under `PLAYWRIGHT_BROWSERS_PATH`.
 */
const CHROMIUM = playwright({
  launchOptions: {
    headless: true,
  },
});

export default defineConfig({
  css: STUDIO_CSS,
  lint: UI_LINT,
  plugins: [studioCssModules()],
  test: {
    // Components render with the scoped class names of the deployed build.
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
          include: ['axe-core', 'remix/component/test'],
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
