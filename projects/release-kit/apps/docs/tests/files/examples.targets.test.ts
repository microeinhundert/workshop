import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Struct } from 'effect';

import { APP_FILES, APP_MANUAL, APP_VERSION, buildApp, draftedApp } from '#tests/helpers/app-world.ts';
import { exampleText, manifest } from '#tests/helpers/example-repository.ts';
import { archiveListing } from '#tests/helpers/example-shell.ts';
import { exampleWorld, widgetsAt } from '#tests/helpers/example-world.ts';
import { deploymentAnswers, registryAnswers } from '#tests/helpers/release-answers.ts';
import { settingsAnswers } from '#tests/helpers/settings-answers.ts';
import { assertExample, assertShows, type ShownExample } from '#tests/helpers/shown-example.ts';
import { allAnswers, CHECK, COMMAND_TIMEOUT, deployed, legOf, NOTHING_STAGED, PLAN, PROJECT } from '#tests/helpers/widgets-world.ts';

/**
 * GitHub's settings of a Project whose configuration has the given name and one lane.
 */
const settingsOf = (project: string) => {
  return () => {
    return settingsAnswers([`${project}/prod`], `@acme/${project}@*`);
  };
};

/**
 * The themes, which a build script writes into a folder.
 */
const THEMES = {
  'packages/widgets-themes/LICENSE': 'MIT License\n',
  'packages/widgets-themes/package.json': manifest('@acme/widgets-themes', '1.4.0', {
    private: true,
    scripts: {
      build: `mkdir -p dist/themes && echo '{}' > dist/themes/dark.json && echo '{}' > dist/themes/light.json`,
    },
  }),
};

/**
 * The website, which its `build` script builds.
 */
const SITE = {
  'packages/widgets-site/package.json': manifest('@acme/widgets-site', '1.4.0', {
    private: true,
    scripts: {
      build: 'mkdir -p dist',
    },
  }),
};

/**
 * GitHub Pages turned on, with GitHub Actions as its source.
 */
const PAGES_ON = {
  'GET /pages': {
    build_type: 'workflow',
    html_url: 'https://acme.github.io/widgets/',
  },
};

/**
 * The outputs of each kind of target.
 */
const TARGETS: readonly ShownExample[] = [
  {
    args: PLAN,
    config: 'targets/npm.config.ts',
    file: 'targets/npm-plan.txt',
    job: 'summary',
    world: {
      answers: () => {
        return allAnswers(
          settingsAnswers(['widgets/beta', 'widgets/prod'], 'widgets@*'),
          {
            'GET /actions/secrets': {
              secrets: [{ name: 'WIDGETS_NPM_TOKEN' }],
              total_count: 1,
            },
          },
          registryAnswers(['1.3.0'], {
            latest: '1.3.0',
          }),
          deploymentAnswers([deployed('1.3.0')]),
        );
      },
      files: Struct.assign(widgetsAt('1.4.0'), {
        'packages/widgets/README.npm.md': '# Widgets\n',
      }),
      npm: NOTHING_STAGED,
    },
  },
  {
    args: PLAN,
    config: 'targets/pages.config.ts',
    file: 'targets/pages-plan.txt',
    job: 'summary',
    world: {
      answers: () => {
        return allAnswers(settingsOf('widgets-site')(), PAGES_ON);
      },
      files: SITE,
    },
  },
  {
    args: ['setup', ...PROJECT],
    config: 'targets/pages.config.ts',
    file: 'targets/pages-setup.txt',
    world: {
      answers: settingsOf('widgets-site'),
      files: SITE,
    },
  },
  {
    args: PLAN,
    config: 'targets/files/packed-folder.config.ts',
    file: 'targets/files/packed-folder-plan.txt',
    job: 'summary',
    world: {
      answers: settingsOf('widgets-themes'),
      files: THEMES,
    },
  },
  {
    args: PLAN,
    config: 'targets/files/runners.config.ts',
    file: 'targets/files/runners-plan.txt',
    job: 'summary',
    world: {
      answers: settingsOf('widgets-cli'),
      files: {
        'packages/widgets-cli/package.json': manifest('@acme/widgets-cli', '1.4.0', {
          scripts: {
            compile: 'mkdir -p dist',
            'compile:windows': 'mkdir -p dist',
          },
        }),
      },
    },
  },
  {
    args: CHECK,
    config: 'targets/files/person.config.ts',
    file: 'targets/files/person-check.txt',
    world: {
      files: APP_FILES,
    },
  },
  {
    args: ['job', 'deploy', ...legOf('prod', '@acme/widgets-app')],
    config: 'targets/files/person.config.ts',
    file: 'targets/files/waiting.txt',
    job: 'summary',
    world: draftedApp([APP_MANUAL]),
  },
  {
    args: ['job', 'deploy', ...legOf('prod', '@acme/widgets-app')],
    config: 'targets/files/person.config.ts',
    environment: {
      GITHUB_EVENT_NAME: 'workflow_dispatch',
      RELEASE_KIT_REJECT: APP_VERSION,
    },
    file: 'targets/files/given-up.txt',
    job: 'summary',
    world: draftedApp([APP_MANUAL]),
  },
  {
    args: ['attach', ...PROJECT, APP_VERSION],
    before: buildApp,
    config: 'targets/files/person.config.ts',
    file: 'targets/files/attached.txt',
    world: draftedApp([APP_MANUAL]),
  },
];

layer(NodeServices.layer)('The outputs the pages about targets show', (it) => {
  it.effect.each(TARGETS)('$file is what release-kit gives', assertExample, COMMAND_TIMEOUT);

  it.effect(
    'a packed file holds its paths under their own names',
    () => {
      return Effect.gen(function* () {
        const configuration = yield* exampleText('targets/files/packed-folder.config.ts');

        const { job, root } = yield* exampleWorld({
          answers: settingsOf('widgets-themes'),
          files: Struct.assign(THEMES, {
            'release.config.ts': configuration,
          }),
        });

        const built = yield* job(['job', 'build', ...PROJECT, '--out', 'out']);

        assert.strictEqual(built.exitCode, 0, built.printed);

        const listing = yield* archiveListing(root, 'out/@acme+widgets-themes@1.4.0+widgets-themes-1.4.0.tar.gz/content');

        yield* assertShows(listing, 'targets/files/packed-folder-content.txt');
      });
    },
    COMMAND_TIMEOUT,
  );
});
