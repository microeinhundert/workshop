import { Array, Effect, Function, Option, pipe, Schema } from 'effect';
import { HttpClientRequest, HttpClientResponse } from 'effect/http';

import type { GitHubConnection } from '#src/shared/api/github-connection.ts';
import { listing, readCall } from '#src/shared/api/github-reads.ts';
import { repositoryUrl } from '#src/shared/api/github-rest.ts';
import { ADMINISTRATION_WRITE, sendWrite } from '#src/shared/api/github-settings.ts';
import { type Environment, type EnvironmentProtection, type RefMode, type RefPolicy, RefPolicySchema, type Reviewer, ReviewerSchema, type StoredRefPolicy } from '#src/shared/model/github-settings.ts';

/**
 * The permission of a fine-grained token that reads environments and their ref policies.
 */
const ENVIRONMENTS_READ = 'actions: read';

/**
 * An environment's ref policy setting as the REST API holds it: none for any ref.
 */
const BranchPolicyBodySchema = Schema.NullOr(
  Schema.Struct({
    custom_branch_policies: Schema.Boolean,
    protected_branches: Schema.Boolean,
  }),
);

/**
 * An environment as `GET /environments` lists it: its name, its protection rules (reviewers among them) and its ref
 * policy setting.
 */
const EnvironmentBodySchema = Schema.Struct({
  deployment_branch_policy: BranchPolicyBodySchema.pipe(Schema.optionalKey),
  name: Schema.NonEmptyString,
  protection_rules: Schema.Array(
    Schema.Struct({
      prevent_self_review: Schema.Boolean.pipe(Schema.optionalKey),
      reviewers: Schema.Array(
        Schema.Struct({
          reviewer: Schema.Struct({
            id: Schema.Int,
          }),
          type: ReviewerSchema.fields.type,
        }),
      ).pipe(Schema.optionalKey),
      type: Schema.String,
      wait_timer: Schema.Int.pipe(Schema.optionalKey),
    }),
  ).pipe(Schema.optionalKey),
});

/**
 * An environment as the REST API lists it.
 */
type EnvironmentBody = typeof EnvironmentBodySchema.Type;

/**
 * A page of `GET /environments`.
 */
const decodeEnvironments = HttpClientResponse.schemaBodyJson(
  Schema.Struct({
    environments: Schema.Array(EnvironmentBodySchema),
  }),
);

/**
 * A page of `GET /environments/{name}/deployment-branch-policies`; a policy made before tags could be named is a
 * branch's.
 */
const decodeRefPolicies = HttpClientResponse.schemaBodyJson(
  Schema.Struct({
    branch_policies: Schema.Array(
      Schema.Struct({
        id: Schema.Int,
        name: Schema.NonEmptyString,
        type: RefPolicySchema.fields.type.pipe(Schema.optionalKey),
      }),
    ),
  }),
);

/**
 * Sets the body of `PUT /environments/{name}`: its ref policy setting, and its protection rules only where it has them.
 * The API's description does not say that a field left out keeps its value, so the wait timer and self-review rule an
 * environment has go back as they are; but GitHub reads a `reviewers` or `wait_timer` key, even an empty one, as asking
 * for that rule, which a private repository off GitHub Enterprise refuses.
 */
const encodeEnvironment = HttpClientRequest.schemaBodyJson(
  Schema.Struct({
    deployment_branch_policy: BranchPolicyBodySchema,
    prevent_self_review: Schema.Boolean.pipe(Schema.optionalKey),
    reviewers: Schema.Array(ReviewerSchema).pipe(Schema.optionalKey),
    wait_timer: Schema.Int.pipe(Schema.optionalKey),
  }),
);

/**
 * Sets the body of `POST /environments/{name}/deployment-branch-policies`.
 */
const encodeRefPolicy = HttpClientRequest.schemaBodyJson(RefPolicySchema);

/**
 * The REST address of an environment, its name's slashes encoded.
 */
const environmentUrl = (repository: string, name: string) => {
  return `${repository}/environments/${encodeURIComponent(name)}`;
};

/**
 * Which refs an environment with a ref policy setting accepts: its custom policies' or the protected branches.
 */
const policyMode = (policy: { readonly custom_branch_policies: boolean }): RefMode => {
  if (!policy.custom_branch_policies) {
    return 'protected';
  }

  return 'custom';
};

/**
 * Which refs an environment accepts, by its ref policy setting.
 */
const refModeOf = (body: EnvironmentBody): RefMode => {
  return Option.match(Option.fromNullishOr(body.deployment_branch_policy), {
    onNone: Function.constant('any'),
    onSome: policyMode,
  });
};

/**
 * The minutes an environment holds a job before it runs, from its protection rules; none without a wait timer.
 */
const waitTimerOf = (body: EnvironmentBody) => {
  return pipe(
    body.protection_rules ?? [],
    Array.findFirst((rule) => {
      return Option.fromUndefinedOr(rule.wait_timer);
    }),
    Option.getOrElse(Function.constant(0)),
  );
};

/**
 * An environment's required reviewers, from its protection rules.
 */
const reviewersOf = (body: EnvironmentBody): readonly Reviewer[] => {
  return Array.flatMap(body.protection_rules ?? [], (rule) => {
    return Array.map(rule.reviewers ?? [], (entry) => {
      return {
        id: entry.reviewer.id,
        type: entry.type,
      };
    });
  });
};

/**
 * The custom ref policies an environment holds.
 */
const policiesOf = Effect.fnUntraced(function* (connection: GitHubConnection, repository: string, environment: string) {
  const call = readCall(`${environmentUrl(repository, environment)}/deployment-branch-policies`, `listing the ref policies of ${environment}`, ENVIRONMENTS_READ);

  const policies = yield* listing(connection, call, (response) => {
    return Effect.map(decodeRefPolicies(response), (page) => {
      return page.branch_policies;
    });
  });

  return Array.map(policies, (policy): StoredRefPolicy => {
    return {
      id: policy.id,
      name: policy.name,
      type: policy.type ?? 'branch',
    };
  });
});

/**
 * The custom ref policies of an environment of the repository.
 */
export const refPoliciesOf = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.refPolicies')(function* (environment: string) {
    const repository = yield* repositoryUrl(connection);

    return yield* policiesOf(connection, repository, environment);
  });
};

/**
 * An environment with the refs of its custom policies, read where its mode is `custom`.
 */
const withRefs = Effect.fnUntraced(function* (connection: GitHubConnection, repository: string, body: EnvironmentBody) {
  const refMode = refModeOf(body);

  const environment: Environment = {
    name: body.name,
    preventSelfReview: Array.some(body.protection_rules ?? [], (rule) => {
      return rule.prevent_self_review === true;
    }),
    refMode,
    refs: [],
    reviewers: reviewersOf(body),
    waitTimer: waitTimerOf(body),
  };

  if (refMode !== 'custom') {
    return environment;
  }

  return {
    ...environment,
    refs: yield* policiesOf(connection, repository, body.name),
  };
});

/**
 * The repository's environments, each with its reviewers and the refs it accepts.
 */
export const environmentsOf = Effect.fnUntraced(function* (connection: GitHubConnection) {
  const repository = yield* repositoryUrl(connection);
  const call = readCall(`${repository}/environments`, "listing the repository's environments", ENVIRONMENTS_READ);

  const listed = yield* listing(connection, call, (response) => {
    return Effect.map(decodeEnvironments(response), (page) => {
      return page.environments;
    });
  });

  return yield* Effect.forEach(
    listed,
    (body) => {
      return withRefs(connection, repository, body);
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * The ref policy setting of a protection: custom policies, or none for any ref.
 */
const branchPolicyOf = (protection: EnvironmentProtection): typeof BranchPolicyBodySchema.Type => {
  if (protection.refMode !== 'custom') {
    return null;
  }

  return {
    custom_branch_policies: true,
    protected_branches: false,
  };
};

/**
 * The reviewers of a protection and whether they may approve their own runs; none where it has no reviewers.
 */
const reviewersRuleOf = (protection: EnvironmentProtection) => {
  if (Array.isReadonlyArrayEmpty(protection.reviewers)) {
    return {};
  }

  return {
    prevent_self_review: protection.preventSelfReview,
    reviewers: protection.reviewers,
  };
};

/**
 * The wait timer of a protection; none where it has no wait timer.
 */
const waitTimerRuleOf = (protection: EnvironmentProtection) => {
  if (protection.waitTimer === 0) {
    return {};
  }

  return {
    wait_timer: protection.waitTimer,
  };
};

/**
 * Creates an environment or sets its reviewers and ref policy setting.
 */
export const putEnvironment = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.putEnvironment')(function* (name: string, protection: EnvironmentProtection) {
    const repository = yield* repositoryUrl(connection);

    const request = yield* HttpClientRequest.put(environmentUrl(repository, name)).pipe(
      encodeEnvironment({
        deployment_branch_policy: branchPolicyOf(protection),
        ...reviewersRuleOf(protection),
        ...waitTimerRuleOf(protection),
      }),
      Effect.orDie,
    );

    yield* sendWrite(connection, {
      doing: `setting up the environment ${name}`,
      permission: ADMINISTRATION_WRITE,
      request,
    });
  });
};

/**
 * Adds a ref an environment with custom ref policies accepts.
 */
export const addRefPolicy = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.addRefPolicy')(function* (environment: string, policy: RefPolicy) {
    const repository = yield* repositoryUrl(connection);
    const request = yield* HttpClientRequest.post(`${environmentUrl(repository, environment)}/deployment-branch-policies`).pipe(encodeRefPolicy(policy), Effect.orDie);

    yield* sendWrite(connection, {
      doing: `adding the ${policy.type} ${policy.name} to ${environment}`,
      permission: ADMINISTRATION_WRITE,
      request,
    });
  });
};

/**
 * Removes a ref policy of an environment by its id.
 */
export const removeRefPolicy = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.removeRefPolicy')(function* (environment: string, policy: number) {
    const repository = yield* repositoryUrl(connection);

    yield* sendWrite(connection, {
      doing: `removing ref policy ${policy} of ${environment}`,
      permission: ADMINISTRATION_WRITE,
      request: HttpClientRequest.delete(`${environmentUrl(repository, environment)}/deployment-branch-policies/${policy}`),
    });
  });
};

/**
 * Deletes an environment.
 */
export const deleteEnvironment = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.deleteEnvironment')(function* (name: string) {
    const repository = yield* repositoryUrl(connection);

    yield* sendWrite(connection, {
      doing: `deleting the environment ${name}`,
      permission: ADMINISTRATION_WRITE,
      request: HttpClientRequest.delete(environmentUrl(repository, name)),
    });
  });
};
