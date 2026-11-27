import { STUDIO_LINT } from '@studio/oxlint-config/preset';
import { STUDIO_CSS, studioCssModules } from '@studio/vite-plugins/css-modules';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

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
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    // Test files of one worker share a module graph; a test keeps its state in its own scope or resets it.
    isolate: false,
    restoreMocks: true,
    unstubGlobals: true,
  },
});
