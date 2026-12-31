import { RESTRICTED_GLOBALS } from '@microeinhundert/oxlint-config/effect-replacements';
import { type Exemptions, HOUSE_COVERAGE, packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { Array } from 'effect';
import { defineConfig } from 'vite-plus';

import { STORIES_EXEMPTIONS } from '#src/app/vite.ts';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: Exemptions = [
  ...STORIES_EXEMPTIONS,
  {
    // Workspaces of a repository of their own, as small as Storybook lets them be, and the configuration that shows
    // them. Nothing installs them: what they import is what this package has.
    files: ['tests/fixtures/**'],
    rules: {
      'effecttsgo/async-function': 'off',
      'house/declared-dependencies': 'off',
      'house/no-unlisted-package': 'off',
      'house/package-layout': 'off',
      'import/no-default-export': 'off',
    },
  },
  {
    // Storybook reads a contributor's `.storybook/` as text and knows its configuration by the names `defineMain` and
    // `definePreview`, so the shell's functions carry them too.
    files: ['src/app/main.ts', 'src/app/preview.ts'],
    rules: {
      'house/no-rename-alias': 'off',
    },
  },
  {
    // Storybook loads its configuration and runs a preview's hooks outside any runtime, and Vitest a command.
    files: ['src/app/main.ts', 'src/app/preview.ts', 'src/app/vite/watch-page.ts'],
    rules: {
      'house/no-detached-effect-run': 'off',
    },
  },
  {
    // What a contributor's stylesheet styles is the document, and its rules are
    // the document's; and what a story may focus hangs on the frame it is in.
    files: ['src/app/preview.ts', 'src/shared/lib/inert-frame.ts', 'src/shared/lib/mounted-styles.ts'],
    rules: {
      'house/no-direct-dom': 'off',
    },
  },
  {
    // What the shell adds to Storybook's own window, which reads the head of its page, the reader's system and how much
    // room a story has, and to its docs pages, which read how high a story is.
    files: ['src/app/ui/manager.ts', 'src/shared/lib/color-scheme.ts', 'src/shared/lib/fitted-frames.ts', 'src/shared/lib/fitted-stories.ts'],
    rules: {
      'house/no-direct-dom': 'off',
    },
  },
  {
    // The setup files of the stories' tests, whose cases Storybook writes: a hook
    // is the only place left to look at each, and Vitest awaits its promise.
    files: ['src/app/accessibility-setup.ts', 'src/app/picture-setup.ts', 'src/app/watch-setup.ts'],
    rules: {
      'effecttsgo/async-function': 'off',
      'house/no-detached-effect-run': 'off',
      'house/no-direct-dom': 'off',
      'vitest/no-hooks': 'off',
      'vitest/no-standalone-expect': 'off',
      'vitest/require-top-level-describe': 'off',
    },
  },
  {
    // What looks into the accessibility of a story reads the page it left, and takes the focus through it.
    files: ['src/shared/lib/announcements.ts', 'src/shared/lib/axe-faults.ts', 'src/shared/lib/focused-pixels.ts', 'src/shared/lib/walked-focus.ts'],
    rules: {
      'house/no-direct-dom': 'off',
    },
  },
  {
    // Vitest awaits the promise of a command and a story that of a key, and Storybook gives one for its own run of axe.
    files: ['src/app/keys.ts', 'src/app/vite/story-commands.ts', 'src/shared/lib/story-axe.ts'],
    rules: {
      'effecttsgo/async-function': 'off',
    },
  },
  {
    // Only another method in place of the browser's own keeps every script of a story from moving the focus.
    files: ['src/shared/lib/inert-frame.ts'],
    rules: {
      'house/no-mutation': 'off',
    },
  },
  {
    // The condition of a stylesheet's rule is changed by writing it, so the type of one lets it be written.
    files: ['src/shared/lib/media-emulation.ts'],
    rules: {
      'eslint/no-param-reassign': 'off',
      'house/no-mutation': 'off',
      'house/readonly-types': 'off',
    },
  },
  {
    // Storybook awaits the promise of a step. Its failure keeps the place in the code and the values it compares only
    // as the same error, so the name of the step is written into that.
    files: ['src/shared/lib/named-step.ts'],
    rules: {
      'eslint/no-param-reassign': 'off',
      'house/no-detached-effect-run': 'off',
      'house/no-mutation': 'off',
      'house/no-predicate-is-error': 'off',
    },
  },
  {
    // Vite reads the settings of the stories' tests at once, outside
    // any runtime, and only Node's process says which system this is.
    files: ['src/app/vite.ts'],
    rules: {
      'eslint/no-restricted-globals': [
        'error',
        ...Array.filter(RESTRICTED_GLOBALS, ({ name }) => {
          return name !== 'process';
        }),
      ],
    },
  },
];

export default defineConfig(
  packageConfig({
    exemptions: PACKAGE_EXEMPTIONS,
    test: {
      coverage: {
        ...HOUSE_COVERAGE,
        // What only runs inside a Storybook, or in the browser of the stories' tests, which the suites of the built
        // Storybook and every contributor's stories do; and `cli.ts`, which only runs the build on Node's platform, and
        // `stories.ts`, which only names this folder and which the tests of the docs shell run.
        exclude: [
          'src/app/accessibility-setup.ts',
          'src/app/cli.ts',
          'src/app/keys.ts',
          'src/app/picture-setup.ts',
          'src/app/preview.ts',
          'src/app/stories.ts',
          'src/app/ui/manager.ts',
          'src/app/vite.ts',
          'src/app/vite/emulate-media-features.ts',
          'src/app/vite/story-commands.ts',
          'src/app/vite/watch-page.ts',
          'src/app/watch-setup.ts',
          'src/shared/lib/announcements.ts',
          'src/shared/lib/axe-faults.ts',
          'src/shared/lib/color-scheme.ts',
          'src/shared/lib/element-name.ts',
          'src/shared/lib/fitted-frames.ts',
          'src/shared/lib/fitted-stories.ts',
          'src/shared/lib/focused-pixels.ts',
          'src/shared/lib/inert-frame.ts',
          'src/shared/lib/mounted-styles.ts',
          'src/shared/lib/named-step.ts',
          'src/shared/lib/refuse-pages.ts',
          'src/shared/lib/shown-story.ts',
          'src/shared/lib/story-axe.ts',
          'src/shared/lib/test-browser.ts',
          'src/shared/lib/walked-focus.ts',
          'src/shared/ui/**',
        ],
      },
    },
  }),
);
