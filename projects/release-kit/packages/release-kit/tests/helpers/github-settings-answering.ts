import { Array, Function, Match, Option, pipe, String } from 'effect';

import type { Environment, RefMode } from '#src/shared/model/github-settings.ts';
import type { WorldSettings } from '#tests/helpers/fake-world.ts';
import { jsonResponse } from '#tests/helpers/json-response.ts';
import { notFound, pageOf } from '#tests/helpers/scripted-paging.ts';

/**
 * An environment's ref policy setting as GitHub lists it: none for one that accepts any ref.
 */
const branchPolicyBody = (refMode: RefMode) => {
  return Match.value(refMode).pipe(
    Match.when('any', Function.constNull),
    Match.orElse((mode) => {
      return {
        custom_branch_policies: mode === 'custom',
        protected_branches: mode === 'protected',
      };
    }),
  );
};

/**
 * An environment's reviewers as one protection rule, with whether they may review their own deployment; none for an
 * environment without reviewers.
 */
const reviewersRule = (environment: Environment) => {
  return Array.match(environment.reviewers, {
    onEmpty: Array.empty,
    onNonEmpty: (listed) => {
      const reviewers = Array.map(listed, (reviewer) => {
        return {
          reviewer: {
            id: reviewer.id,
          },
          type: reviewer.type,
        };
      });

      return [
        {
          prevent_self_review: environment.preventSelfReview,
          reviewers,
          type: 'required_reviewers',
        },
      ];
    },
  });
};

/**
 * An environment's wait timer as one protection rule; none for an environment that does not wait.
 */
const waitTimerRule = (environment: Environment) => {
  const rule = {
    type: 'wait_timer',
    wait_timer: environment.waitTimer,
  };

  return Array.filter([rule], (candidate) => {
    return candidate.wait_timer > 0;
  });
};

/**
 * An environment's protection rules as GitHub lists them: its reviewers, then its wait timer, each where it has one.
 */
const protectionRulesBody = (environment: Environment) => {
  return Array.appendAll(reviewersRule(environment), waitTimerRule(environment));
};

/**
 * GitHub's answer to a read of whether immutable releases are on: 404 where they are off.
 */
const immutableAnswer = (enabled: boolean) => {
  if (!enabled) {
    return notFound();
  }

  return jsonResponse(200, {
    enabled,
  });
};

/**
 * GitHub's answer to a listing of the repository's environments.
 */
const environmentsAnswer = (environments: readonly Environment[], url: URL) => {
  return jsonResponse(200, {
    environments: Array.map(pageOf(url, environments), (environment) => {
      return {
        deployment_branch_policy: branchPolicyBody(environment.refMode),
        name: environment.name,
        protection_rules: protectionRulesBody(environment),
      };
    }),
    total_count: environments.length,
  });
};

/**
 * GitHub's answer to a listing of an environment's ref policies, 404 for an environment the repository lacks.
 */
const refPoliciesAnswer = (environments: readonly Environment[], path: string, url: URL) => {
  const environment = Array.findFirst(environments, (candidate) => {
    return path === `/environments/${encodeURIComponent(candidate.name)}/deployment-branch-policies`;
  });

  return Option.match(environment, {
    onNone: notFound,
    onSome: (found) => {
      return jsonResponse(200, {
        branch_policies: pageOf(url, found.refs),
        total_count: found.refs.length,
      });
    },
  });
};

/**
 * GitHub's answer to a listing of secrets: the repository's own, none shared by an organization.
 */
const secretsAnswer = (names: readonly string[], url: URL) => {
  const secrets = Array.map(pageOf(url, names), (name) => {
    return {
      name,
    };
  });

  return jsonResponse(200, {
    secrets,
    total_count: names.length,
  });
};

/**
 * GitHub's answer to a read the token may not make, as it answers a job's workflow token.
 */
const refusedAnswer = () => {
  return jsonResponse(403, {
    message: 'Resource not accessible by integration',
  });
};

/**
 * GitHub's answer to a listing of the repository's own secrets: their names, or 403 to a token that may not list them.
 */
const listedSecretsAnswer = (secrets: Option.Option<readonly string[]>, url: URL) => {
  return Option.match(secrets, {
    onNone: refusedAnswer,
    onSome: (names) => {
      return secretsAnswer(names, url);
    },
  });
};

/**
 * GitHub's answer to a read of the repository's settings, 404 for one it does not hold or a repository scripted
 * without settings.
 */
export const settingsAnswer = (scripted: undefined | WorldSettings, path: string, url: URL) => {
  return Option.match(Option.fromUndefinedOr(scripted), {
    onNone: notFound,
    onSome: (settings) => {
      if (pipe(path, String.startsWith('/environments/'))) {
        return refPoliciesAnswer(settings.environments, path, url);
      }

      return Match.value(path).pipe(
        Match.when('/environments', () => {
          return environmentsAnswer(settings.environments, url);
        }),
        Match.when('/immutable-releases', () => {
          return immutableAnswer(settings.immutableReleases);
        }),
        Match.when('/actions/secrets', () => {
          return listedSecretsAnswer(settings.secrets, url);
        }),
        Match.when('/actions/organization-secrets', () => {
          return secretsAnswer([], url);
        }),
        Match.when('/user', () => {
          return jsonResponse(200, {
            id: settings.viewer,
          });
        }),
        Match.orElse(notFound),
      );
    },
  });
};

/**
 * Whether a path reads the repository's settings rather than its releases and Deployments.
 */
export const isSettingsPath = (path: string) => {
  return Array.some(['/environments', '/immutable-releases', '/actions/', '/user'], (prefix) => {
    return pipe(path, String.startsWith(prefix));
  });
};
