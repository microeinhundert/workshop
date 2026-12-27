import { NodeServices } from '@effect/platform-node';
import { defineMain as defineStorybookMain, type StorybookConfig } from '@storybook/react-vite/node';
import tailwindcss from '@tailwindcss/vite';
import { Array, Effect, Path, pipe, String } from 'effect';

import { withPlugins } from '#src/app/vite/with-plugins.ts';
import { contributorFolders } from '#src/shared/api/contributors.ts';
import { contributorStories } from '#src/shared/model/contributor.ts';

/**
 * The addons of every Storybook.
 */
const SHARED_ADDONS = ['@storybook/addon-docs', '@storybook/addon-a11y'];

/**
 * What is the same in every contributor's Storybook: the addons, the compiler of the stylesheets, and nothing that
 * reaches the network.
 */
const SHARED_MAIN: Omit<StorybookConfig, 'stories'> = {
  addons: SHARED_ADDONS,
  core: {
    // It would tell the public when this machine's user first used Storybook, and every version in use.
    disableProjectJson: true,
    disableTelemetry: true,
    disableWhatsNewNotifications: true,
    enableCrashReports: false,
  },
  features: {
    experimentalTestSyntax: true,
    menuOnboardingChecklist: false,
    sidebarOnboardingChecklist: false,
  },
  framework: {
    name: '@storybook/react-vite',
    options: {
      builder: {
        viteConfigPath: null,
      },
    },
  },
  // By name at every level, so that a design system reads from its foundations over its parts to its screens.
  storySorts: [
    {
      method: 'alphabetical',
    },
  ],
  typescript: {
    // TypeScript 7.0, which checks the workspace, has no API to read a part's props with; 7.1 has.
    docgenSpecifier: '@typescript/native',
  },
  viteFinal: withPlugins([tailwindcss()]),
};

/**
 * The settings of a contributor's Storybook, which its `.storybook/main.ts` exports, given that folder
 * (`import.meta.dirname`). A story has the same title and address there as in the one Storybook of the repository.
 */
export const defineMain = (configuration: string): StorybookConfig => {
  const contributor = pipe(configuration, String.split('/'), Array.dropRight(1), Array.join('/'));

  return defineStorybookMain({
    ...SHARED_MAIN,
    // A story runs as a test in the workspace it belongs to, so only there does the button that runs them lead
    // anywhere.
    addons: [...SHARED_ADDONS, '@storybook/addon-vitest'],
    stories: [...contributorStories(contributor, '..')],
  });
};

/**
 * The settings of the one Storybook that shows the stories of every contributor of the repository at `root`, given the
 * folder of its own configuration.
 */
export const defineHostMain = (root: string, configuration: string): Promise<StorybookConfig> => {
  return Effect.gen(function* () {
    const path = yield* Path.Path;
    const contributors = yield* contributorFolders(path.resolve(root), path.dirname(configuration));

    return defineStorybookMain({
      ...SHARED_MAIN,
      stories: Array.flatMap(contributors, (contributor) => {
        return contributorStories(contributor, path.relative(configuration, contributor));
      }),
    });
  }).pipe(Effect.provide(NodeServices.layer), Effect.runPromise);
};
