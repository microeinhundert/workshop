import { Array, Record, type Schema, Struct } from 'effect';

import type { PlatformAnswers } from '#tests/helpers/stand-in-github.ts';

/**
 * GitHub's answer for the secrets of a repository, by their names.
 */
export const secretsAnswer = (names: readonly string[]) => {
  return {
    'GET /actions/secrets': {
      secrets: Array.map(names, (name) => {
        return {
          name,
        };
      }),
      total_count: names.length,
    },
  };
};

/**
 * GitHub's answer for an environment that only chosen branches and tags may deploy to, and that has no reviewers.
 */
const environmentBody = (name: string) => {
  return {
    deployment_branch_policy: {
      custom_branch_policies: true,
      protected_branches: false,
    },
    name,
    protection_rules: [],
  };
};

/**
 * GitHub's answer for the branches and tags an environment accepts: the default branch and the given tags.
 */
const acceptedRefs = (tags: string) => {
  return {
    branch_policies: [
      {
        id: 1,
        name: 'main',
        type: 'branch',
      },
      {
        id: 2,
        name: tags,
        type: 'tag',
      },
    ],
    total_count: 2,
  };
};

/**
 * GitHub's answers for settings as `release-kit setup` makes them: an environment for each lane, which accepts the
 * default branch and the given tags, immutable releases and the npm token's secret.
 */
export const settingsAnswers = (environments: readonly string[], tags = '@acme/widgets@*'): PlatformAnswers => {
  const policies = Record.fromIterableWith(environments, (name): readonly [string, Schema.Json] => {
    return [`GET /environments/${name}/deployment-branch-policies`, acceptedRefs(tags)];
  });

  return Struct.assign(policies, {
    ...secretsAnswer(['NPM_TOKEN']),
    'GET /environments': {
      environments: Array.map(environments, environmentBody),
      total_count: environments.length,
    },
    'GET /immutable-releases': {
      enabled: true,
    },
  });
};
