import { Array } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import type { ObservedSettings } from '#src/features/settings/model/settings-drift.ts';
import type { Environment } from '#src/shared/model/github-settings.ts';

/**
 * A Project with an npm target and a Pages site: `prod` fed by releases and approved, `beta` after it and approved,
 * `next` pushed from `develop`, `hotfix` by manual runs and `preview` by pull requests, which no target carries (a
 * Pages site carries only `prod`, since it declines pushed and pull request lanes).
 */
export const MIXED: ReleaseConfigInput = {
  lanes: {
    beta: {
      after: 'prod',
      approval: true,
      source: 'release',
    },
    hotfix: {
      approval: false,
      source: 'dispatch',
    },
    next: {
      approval: false,
      source: {
        push: {
          branches: ['develop'],
        },
      },
    },
    preview: {
      approval: false,
      instance: 'preview-{number}',
      source: 'pull_request',
    },
    prod: {
      approval: true,
      source: 'release',
    },
  },
  name: 'widgets',
  targets: [
    {
      kind: 'npm',
      lanes: ['beta', 'hotfix', 'prod'],
      secrets: {
        npmToken: 'WIDGETS_NPM',
      },
      tag: 'widgets@{version}',
      workspace: '@acme/widgets',
    },
    {
      kind: 'pages',
      lanes: ['prod'],
      outputDirectory: 'dist',
      workspace: '@acme/site',
    },
  ],
  verify: {
    workflow: 'ci.yml',
  },
};

/**
 * The environments `setup` makes of {@link MIXED} on a public repository, as GitHub then holds them.
 */
export const SET_UP: readonly Environment[] = [
  {
    name: 'widgets/beta',
    preventSelfReview: false,
    refMode: 'custom',
    refs: [
      {
        id: 1,
        name: 'main',
        type: 'branch',
      },
      {
        id: 2,
        name: 'widgets@*',
        type: 'tag',
      },
    ],
    reviewers: [],
    waitTimer: 0,
  },
  {
    name: 'widgets/hotfix',
    preventSelfReview: false,
    refMode: 'any',
    refs: [],
    reviewers: [],
    waitTimer: 0,
  },
  {
    name: 'widgets/next',
    preventSelfReview: false,
    refMode: 'custom',
    refs: [
      {
        id: 3,
        name: 'develop',
        type: 'branch',
      },
    ],
    reviewers: [],
    waitTimer: 0,
  },
  {
    name: 'widgets/prod',
    preventSelfReview: false,
    refMode: 'custom',
    refs: [
      {
        id: 4,
        name: '@acme/site@*',
        type: 'tag',
      },
      {
        id: 5,
        name: 'main',
        type: 'branch',
      },
      {
        id: 6,
        name: 'widgets@*',
        type: 'tag',
      },
    ],
    reviewers: [
      {
        id: 41,
        type: 'User',
      },
    ],
    waitTimer: 0,
  },
];

/**
 * The settings of a repository `setup` made {@link MIXED}'s on.
 */
export const SETTLED: ObservedSettings = {
  environments: SET_UP,
  immutableReleases: true,
  secrets: ['WIDGETS_NPM'],
  staleInstances: [],
};

/**
 * The given environments, with the one of a name changed.
 */
export const changed = (name: string, change: (environment: Environment) => Environment) => {
  return Array.map(SET_UP, (environment) => {
    if (environment.name !== name) {
      return environment;
    }

    return change(environment);
  });
};
