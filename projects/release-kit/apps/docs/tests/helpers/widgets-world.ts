import { git } from '@microeinhundert/git/testing';
import type { FileTree } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, pipe, Record } from 'effect';

import { widgetsAt } from '#tests/helpers/example-world.ts';
import { deploymentAnswers, registryAnswers, releaseBody, tagAnswer } from '#tests/helpers/release-answers.ts';
import { settingsAnswers } from '#tests/helpers/settings-answers.ts';
import type { PlatformAnswers } from '#tests/helpers/stand-in-github.ts';
import type { NpmAnswer, NpmAnswers } from '#tests/helpers/stand-in-platforms.ts';

/**
 * The package the examples release.
 */
export const WIDGETS = '@acme/widgets';

/**
 * How long a case may take that makes a git repository and starts the command, two to four seconds alone.
 */
export const COMMAND_TIMEOUT = Duration.toMillis(Duration.seconds(40));

/**
 * The configuration of the first guide.
 */
export const FIRST_CONFIG = 'getting-started/release.config.ts';

/**
 * The arguments of the pull request check on a branch.
 */
export const CHECK = ['check', '--base', 'main'];

/**
 * The arguments that name the Project of an example.
 */
export const PROJECT = ['--config', 'release.config.ts'];

/**
 * The arguments of a job of the publish and deploy matrices for `@acme/widgets` and a lane.
 */
export const legOf = (lane: string, target = WIDGETS) => {
  return [...PROJECT, '--target', target, '--lane', lane];
};

/**
 * The arguments of the plan job.
 */
export const PLAN = ['job', 'plan', ...PROJECT];

/**
 * What a manual run that deploys a version of `@acme/widgets` has in its environment.
 */
export const manualRun = (version: string, lane: string) => {
  return {
    GITHUB_EVENT_NAME: 'workflow_dispatch',
    RELEASE_KIT_LANE: lane,
    RELEASE_KIT_TARGET: WIDGETS,
    RELEASE_KIT_VERSION: version,
  };
};

/**
 * The commit an older version was released from, which the example's repository does not have.
 */
const OLDER_COMMIT = 'a94a8fe5ccb19ba61c4c0873d391e987982fbbd3';

/**
 * What `npm stage` answers while npm holds no version back.
 */
export const NOTHING_STAGED = {
  'stage list @acme/widgets --json': {
    stdout: '[]',
  },
} as const satisfies NpmAnswers;

/**
 * What `npm stage` answers while npm holds 1.4.0 back.
 */
const STAGED = {
  'stage list @acme/widgets --json': {
    stdout: '[{"id":"11111111-1111-4111-8111-111111111111","version":"1.4.0"}]',
  },
  'stage view 11111111-1111-4111-8111-111111111111 --json': {
    stdout: '{"shasum":"b5d4045c3f466fa91fe2cc6abe79232a1a57cdf1"}',
  },
} as const satisfies NpmAnswers;

/**
 * The answer to `npm dist-tag add`, which moves a dist-tag to a version.
 */
export const movesDistTag = (version: string, distTag: string, answer: NpmAnswer = {}) => {
  return {
    [`dist-tag add ${WIDGETS}@${version} ${distTag}`]: answer,
  };
};

/**
 * Several sets of answers as one, a later one replacing an earlier.
 */
export const allAnswers = (...answers: readonly PlatformAnswers[]): PlatformAnswers => {
  return pipe(answers, Array.flatMap(Record.toEntries), Record.fromEntries);
};

/**
 * The GitHub Release of a version of `@acme/widgets`, with its tarball on it.
 */
export const releaseOf = (version: string, id: number, draft = false) => {
  return releaseBody(
    {
      assets: [`acme-widgets-${version}.tgz`],
      draft,
      tag: `${WIDGETS}@${version}`,
    },
    id,
  );
};

/**
 * A Deployment of a version of `@acme/widgets` to a lane.
 */
export const deployed = (version: string, state: 'pending' | 'success' = 'success', lane = 'prod') => {
  return {
    environment: `widgets/${lane}`,
    state,
    target: WIDGETS,
    version,
  };
};

/**
 * The answer to a Deployment being recorded.
 */
export const RECORDS_DEPLOYMENT = {
  'POST /deployments': {
    environment: 'widgets/prod',
    id: 9,
    payload: {},
    ref: 'main',
  },
};

/**
 * What GitHub and npm hold once 1.3.0 is live and the release pull request of 1.4.0 is merged.
 */
export const releasing = {
  answers: () => {
    return allAnswers(
      settingsAnswers(['widgets/prod']),
      registryAnswers(['1.3.0'], {
        latest: '1.3.0',
      }),
      deploymentAnswers([deployed('1.3.0')]),
    );
  },
  files: widgetsAt('1.4.0'),
  npm: NOTHING_STAGED,
};

/**
 * What GitHub and npm hold while 1.3.0 is live and 1.4.0 waits for approval.
 */
export const awaiting = {
  answers: (commit: string) => {
    return allAnswers(
      settingsAnswers(['widgets/prod']),
      registryAnswers(['1.3.0'], {
        latest: '1.3.0',
      }),
      tagAnswer(`${WIDGETS}@1.4.0`, commit),
      tagAnswer(`${WIDGETS}@1.3.0`, OLDER_COMMIT),
      deploymentAnswers([deployed('1.4.0', 'pending'), deployed('1.3.0')]),
      RECORDS_DEPLOYMENT,
      {
        'GET /releases': [releaseOf('1.4.0', 2, true), releaseOf('1.3.0', 1)],
      },
    );
  },
  files: widgetsAt('1.4.0'),
  npm: STAGED,
};

/**
 * What GitHub and npm hold once 1.4.0 is live after 1.3.0, with `latest` at the given version.
 */
export const released = (latest = '1.4.0') => {
  return {
    answers: (commit: string) => {
      return allAnswers(
        settingsAnswers(['widgets/prod']),
        registryAnswers(['1.3.0', '1.4.0'], {
          latest,
        }),
        tagAnswer(`${WIDGETS}@1.4.0`, commit),
        tagAnswer(`${WIDGETS}@1.3.0`, OLDER_COMMIT),
        deploymentAnswers([deployed('1.4.0'), deployed('1.3.0')]),
        RECORDS_DEPLOYMENT,
        {
          'GET /releases': [releaseOf('1.4.0', 2), releaseOf('1.3.0', 1)],
        },
      );
    },
    files: widgetsAt('1.4.0'),
    npm: NOTHING_STAGED,
  };
};

/**
 * The answer to a pull request being opened.
 */
export const OPENS_PULL_REQUEST = {
  'POST /pulls': {
    base: {
      ref: 'main',
    },
    body: '',
    head: {
      ref: 'changeset-release/widgets',
    },
    number: 12,
    title: 'chore(release): widgets',
  },
};

/**
 * Gives the repository a remote `origin` beside it that holds `main` and every tag.
 */
export const pushToOrigin = Effect.fnUntraced(function* (root: string) {
  const origin = `${root}/node_modules/origin.git`;

  yield* git(root, ['init', '--quiet', '--bare', origin]);
  yield* git(root, ['remote', 'add', 'origin', origin]);
  yield* git(root, ['push', '--quiet', '--tags', 'origin', 'HEAD:main']);
});

/**
 * A changeset of a minor release of `@acme/widgets`.
 */
export const CHANGESET: FileTree = {
  '.changeset/two-sizes.md': `---\n'${WIDGETS}': minor\n---\n\nWidgets come in two sizes.\n`,
};
