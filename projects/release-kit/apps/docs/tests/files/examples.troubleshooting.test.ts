import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { guideText } from '@microeinhundert/docs/testing';
import { writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, pipe, String, Struct } from 'effect';

import { APP_ARCHIVE, APP_FILES, APP_MANUAL, APP_VERSION, buildApp, draftedApp } from '#tests/helpers/app-world.ts';
import { shippedText } from '#tests/helpers/example-command.ts';
import { commitAll } from '#tests/helpers/example-repository.ts';
import { writeTooLargeFile } from '#tests/helpers/example-shell.ts';
import { settingsAnswers } from '#tests/helpers/settings-answers.ts';
import { assertExample, brokenConfig, type ShownExample } from '#tests/helpers/shown-example.ts';
import { COMMAND_TIMEOUT, FIRST_CONFIG, legOf, movesDistTag, NOTHING_STAGED, PLAN, PROJECT, released, releasing } from '#tests/helpers/widgets-world.ts';

/**
 * The configuration of an app a person builds.
 */
const APP_CONFIG = 'targets/files/person.config.ts';

/**
 * The messages of a release.
 */
const RELEASE: readonly ShownExample[] = [
  {
    args: ['job', 'publish', ...legOf('prod'), '--artifacts', 'out'],
    config: FIRST_CONFIG,
    exitCode: 1,
    file: 'troubleshooting/no-artifact.txt',
    job: 'log',
    world: releasing,
  },
  {
    args: ['approve', ...PROJECT, '@acme/widgets@1.4.0'],
    config: FIRST_CONFIG,
    exitCode: 1,
    file: 'troubleshooting/old-npm.txt',
    world: {
      npm: {
        '--version': {
          stdout: '10.9.2\n',
        },
      },
    },
  },
  {
    args: ['job', 'deploy', ...legOf('prod')],
    config: FIRST_CONFIG,
    exitCode: 1,
    file: 'troubleshooting/dist-tag-refused.txt',
    job: 'log',
    world: Struct.assign(released('1.3.0'), {
      npm: Struct.assign(
        NOTHING_STAGED,
        movesDistTag('1.4.0', 'latest', {
          exitCode: 1,
          stderr: 'npm error code E403\n',
        }),
      ),
    }),
  },
];

/**
 * The messages about files a person builds.
 */
const FILES: readonly ShownExample[] = [
  {
    args: ['attach', ...PROJECT, APP_VERSION],
    before: (root) => {
      return writeFiles(root, {
        'README.md': '# Widgets\n',
      }).pipe(Effect.andThen(commitAll(root, 'Add a README')));
    },
    config: APP_CONFIG,
    exitCode: 1,
    file: 'troubleshooting/other-checkout.txt',
    world: draftedApp([APP_MANUAL]),
  },
  {
    args: ['attach', ...PROJECT, APP_VERSION],
    before: buildApp,
    config: APP_CONFIG,
    exitCode: 1,
    file: 'troubleshooting/no-github-release.txt',
    world: draftedApp([], {
      'GET /releases': [],
    }),
  },
  {
    args: ['job', 'deploy', ...legOf('prod', '@acme/widgets-app')],
    config: APP_CONFIG,
    exitCode: 1,
    file: 'troubleshooting/file-gone.txt',
    job: 'log',
    world: draftedApp([]),
  },
  {
    args: ['attach', ...PROJECT, APP_VERSION],
    config: APP_CONFIG,
    exitCode: 1,
    file: 'troubleshooting/not-started.txt',
    world: draftedApp([APP_MANUAL, APP_ARCHIVE], {
      'POST /actions/workflows/release.yml/dispatches': {
        documentation_url: 'https://docs.github.com/rest',
        message: 'Resource not accessible by personal access token',
      },
    }),
  },
];

/**
 * What does not change in the messages the guide shows and no example brings about: those of the workflow's own shell,
 * that of a build stopped after a minute at the least, and that of a tag made while a run is on its way.
 */
const UNREACHABLE = [
  ' within five minutes. Fix: check that ',
  ' takes workflow_dispatch, then rerun this workflow.',
  ' did not succeed for ',
  '. Fix: correct what it reports, then rerun this workflow.',
  ' is still running',
  'release-kit/verify/',
  ' had not finished after ',
  ' and was stopped',
  'Where the build needs longer, give the release workflow a higher `build-timeout`, then rerun it; where the command hangs, run it by hand to see what it waits for.',
  ' points at commit ',
  ', but this run releases commit ',
  ' if it was made by mistake, or add a changeset that bumps the version, so the release gets a tag of its own.',
  'No job of the run made',
];

layer(NodeServices.layer)('The messages about a release in the troubleshooting guide', (it) => {
  it.effect.each([...RELEASE, ...FILES])('$file is what release-kit gives', assertExample, COMMAND_TIMEOUT);

  it.effect(
    'a file above the limit of GitHub is refused',
    () => {
      return Effect.gen(function* () {
        const single = yield* brokenConfig(APP_CONFIG, "pack: ['dist/Widgets.app']", "file: 'dist/Widgets.dmg'");

        yield* assertExample({
          args: ['attach', ...PROJECT, APP_VERSION],
          before: (root) => {
            return writeTooLargeFile(root, 'packages/widgets-app/dist/Widgets.dmg');
          },
          config: APP_CONFIG,
          exitCode: 1,
          file: 'troubleshooting/too-large.txt',
          world: Struct.assign(draftedApp([APP_MANUAL]), {
            files: Struct.assign(APP_FILES, {
              'release.config.ts': single,
            }),
          }),
        });
      });
    },
    COMMAND_TIMEOUT,
  );

  it.effect(
    'a version whose files target was removed is named',
    () => {
      return Effect.gen(function* () {
        const renamed = yield* brokenConfig(FIRST_CONFIG, "name: 'widgets'", "name: 'widgets-app'");

        yield* assertExample({
          args: PLAN,
          config: FIRST_CONFIG,
          file: 'troubleshooting/target-gone.txt',
          job: 'summary',
          world: Struct.assign(draftedApp([APP_MANUAL], settingsAnswers(['widgets-app/prod'])), {
            files: Struct.assign(APP_FILES, {
              'release.config.ts': renamed,
            }),
            npm: NOTHING_STAGED,
          }),
        });
      });
    },
    COMMAND_TIMEOUT,
  );

  it.effect('the messages no example can bring about are those release-kit and its workflow have', () => {
    return Effect.gen(function* () {
      const guide = yield* guideText('(guides)/troubleshooting.mdx');
      const shipped = yield* shippedText;

      const unknown = Array.filter(UNREACHABLE, (words) => {
        return !pipe(guide, String.includes(words)) || !pipe(shipped, String.includes(words));
      });

      assert.deepStrictEqual(unknown, []);
    });
  });
});
