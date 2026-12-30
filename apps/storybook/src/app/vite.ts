import { type Exemptions, HOUSE_WORKERS } from '@microeinhundert/oxlint-config/package-config';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { playwright } from '@vitest/browser-playwright';
import type { TestProjectInlineConfiguration } from 'vitest/config';

import { emulateMediaFeatures } from '#src/app/vite/emulate-media-features.ts';
import { accessibilityTree, pictureOfPart } from '#src/app/vite/story-commands.ts';
import { watchPage } from '#src/app/vite/watch-page.ts';

/**
 * The test settings of a project.
 */
type ProjectTest = NonNullable<TestProjectInlineConfiguration['test']>;

/**
 * Whether this machine compares pictures. The originals are drawn on a Mac, and another system draws the same text with
 * other edges, so only a Mac compares; every other check of a story runs everywhere.
 */
const COMPARES_PICTURES = process.platform === 'darwin';

/**
 * The browser the stories run in: headless Chromium, whose media features a
 * story can set and whose pictures are compared with those in `tests/pictures/`.
 */
const STORY_BROWSER: ProjectTest['browser'] = {
  commands: {
    accessibilityTree,
    emulateMediaFeatures,
    pictureOfPart,
    watchPage,
  },
  enabled: true,
  expect: {
    toMatchScreenshot: {
      // Every pixel counts: the default lets a colour move by a few shades, as that of a changed
      // token does. The browser rounds a pixel it blends up in one run and down in the next, so one
      // step of 255 in one channel passes, which nobody sees; a grey one step lighter still fails.
      comparatorName: 'pixelmatch',
      comparatorOptions: {
        includeAA: true,
        threshold: 0.0027,
      },
      resolveScreenshotPath: ({ arg, ext, root }) => {
        return `${root}/tests/pictures/${arg}${ext}`;
      },
    },
  },
  headless: true,
  instances: [
    {
      browser: 'chromium',
    },
  ],
  provider: playwright(),
};

/**
 * Where a house rule does not apply in a contributor's stories and its
 * `.storybook/`, with its reason; the contributor adds them to its own exemptions.
 */
export const STORIES_EXEMPTIONS: Exemptions = [
  {
    // Storybook finds its configuration in this folder alone, takes it as the default export, and a preview or a page
    // draws a stylesheet by importing it. What shows the app's own pages stands outside of the app, as its tests do.
    files: ['.storybook/**/*.{ts,tsx}'],
    rules: {
      'house/package-layout': 'off',
      'house/page-placement': 'off',
      'import/no-default-export': 'off',
      'import/no-unassigned-import': 'off',
    },
  },
  {
    // A story is no part of the app: it is a test beside what it shows, whose steps Storybook awaits as promises and
    // which reads from the page how its part is drawn. So is what its stories share.
    files: ['.storybook/**/*.tsx', 'src/**/*.stories.tsx'],
    rules: {
      'effecttsgo/async-function': 'off',
      'house/declared-dependencies': 'off',
      'house/no-direct-dom': 'off',
    },
  },
];

/**
 * The Vitest project that runs every story of a contributor as a test, beside the
 * project of its other tests: the story renders, its `play` and its `.test()`s pass,
 * its accessibility holds, and on a Mac its picture, where it has one, is the one kept.
 */
export const storiesProject = (directory: string): TestProjectInlineConfiguration => {
  return {
    // The settings of the contributor's other tests, such as what they start first, are not the stories'.
    extends: false,
    plugins: [
      storybookTest({
        configDir: `${directory}/.storybook`,
      }),
    ],
    root: directory,
    test: {
      ...HOUSE_WORKERS,
      // Storybook takes the right to write files from the tests'
      // browser unless a project asks for it, and a picture is one.
      api: {
        allowWrite: COMPARES_PICTURES,
      },
      browser: STORY_BROWSER,
      name: 'stories',
      // What stands later runs first after a story, so its picture is taken before its accessibility is looked into.
      setupFiles: [`${import.meta.dirname}/watch-setup.ts`, `${import.meta.dirname}/accessibility-setup.ts`, ...(COMPARES_PICTURES ? [`${import.meta.dirname}/picture-setup.ts`] : [])],
    },
  };
};
