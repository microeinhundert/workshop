import { type FileTree, writeFiles } from '@microeinhundert/test-kit';

import { manifest } from '#tests/helpers/example-repository.ts';
import type { ExampleWorld } from '#tests/helpers/example-world.ts';
import { deploymentAnswers, releaseBody, tagAnswer } from '#tests/helpers/release-answers.ts';
import { settingsAnswers } from '#tests/helpers/settings-answers.ts';
import type { PlatformAnswers } from '#tests/helpers/stand-in-github.ts';
import { allAnswers, RECORDS_DEPLOYMENT } from '#tests/helpers/widgets-world.ts';

/**
 * The version of the app the examples release.
 */
export const APP_VERSION = '@acme/widgets-app@1.4.0';

/**
 * The file of the app a person builds.
 */
export const APP_ARCHIVE = 'widgets-app-1.4.0-macos-arm64.tar.gz';

/**
 * The file of the app the workflow builds.
 */
export const APP_MANUAL = 'widgets-app-1.4.0-manual.pdf';

/**
 * The app at 1.4.0, whose build git ignores.
 */
export const APP_FILES: FileTree = {
  '.gitignore': 'node_modules\ndist\n',
  'packages/widgets-app/package.json': manifest('@acme/widgets-app', '1.4.0', {
    private: true,
    scripts: {
      manual: 'mkdir -p dist && echo manual > dist/manual.pdf',
    },
  }),
};

/**
 * GitHub's answers for the draft of the app's version with the given files on it.
 */
const draftAnswers = (assets: readonly string[]) => {
  const draft = releaseBody(
    {
      assets,
      draft: true,
      tag: APP_VERSION,
    },
    2,
  );

  return {
    'GET /releases': [draft],
    'GET /releases/2': draft,
  };
};

/**
 * GitHub's answers for the Deployment of the app's version, which waits for its files.
 */
const APP_DEPLOYMENT = deploymentAnswers([
  {
    environment: 'widgets-app/prod',
    files: [
      {
        builder: 'workflow',
        name: APP_MANUAL,
      },
      {
        builder: 'person',
        name: APP_ARCHIVE,
      },
    ],
    state: 'pending',
    target: '@acme/widgets-app',
    version: '1.4.0',
  },
]);

/**
 * What GitHub holds once the app is tagged and its draft has the given files, with further answers.
 */
export const draftedApp = (assets: readonly string[], more: PlatformAnswers = {}): ExampleWorld => {
  return {
    answers: (commit) => {
      return allAnswers(settingsAnswers(['widgets-app/prod'], '@acme/widgets-app@*'), tagAnswer(APP_VERSION, commit), APP_DEPLOYMENT, draftAnswers(assets), RECORDS_DEPLOYMENT, more);
    },
    files: APP_FILES,
  };
};

/**
 * Builds the app, as the person who attaches it does.
 */
export const buildApp = (root: string) => {
  return writeFiles(root, {
    'packages/widgets-app/dist/Widgets.app/Contents/Info.plist': '<plist version="1.0"></plist>\n',
  });
};
