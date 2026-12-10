import { Array, Effect, Function, Option, type Predicate, Result } from 'effect';

import { loadReleaseConfig } from '#src/features/config/lib/config-loading.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { isActive } from '#src/features/observe/model/deployments.ts';
import { environmentNamed, environmentSetUp, type IntendedEnvironment, intendedEnvironments, intendedProtection, isCustom, isLaneInstance, protectionDiffers, requiredSecrets } from '#src/features/settings/model/intended-environments.ts';
import { refChanges } from '#src/features/settings/model/ref-policies.ts';
import { hasPagesTarget, pagesProblems } from '#src/features/settings/model/settings-drift.ts';
import { repositoryWorkspaces } from '#src/features/workspaces/api/workspace-manifests.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { shippedWorkflow, WORKFLOW_COPY, workflowCopy, writeWorkflowCopy } from '#src/shared/api/shipped-workflow.ts';
import type { Environment, Reviewer } from '#src/shared/model/github-settings.ts';

/**
 * The reviewers `setup` gives an environment: those it has, never removed; and where it has none and its lane's
 * approval is the environment's reviewers (which needs reviewers to be available), the admin running `setup`.
 */
const reviewersOf = Effect.fnUntraced(function* (intended: IntendedEnvironment, actual: Option.Option<Environment>) {
  const gitHub = yield* GitHub;

  const kept = Option.match(actual, {
    onNone: Array.empty<Reviewer>,
    onSome: (environment) => {
      return environment.reviewers;
    },
  });

  if (!intended.reviewed || Array.isReadonlyArrayNonEmpty(kept)) {
    return kept;
  }

  const viewer = yield* gitHub.viewer;

  return Array.of(viewer);
});

/**
 * The ref policies an environment held as it was read where it accepted only those, and otherwise as GitHub holds them
 * now that it does: GitHub keeps the policies of an environment that accepts the protected branches, hidden from its
 * listing.
 */
const storedRefs = Effect.fnUntraced(function* (name: string, actual: Option.Option<Environment>) {
  const gitHub = yield* GitHub;
  const custom = Option.filter(actual, isCustom);

  if (Option.isSome(custom)) {
    return custom.value.refs;
  }

  return yield* gitHub.refPolicies(name);
});

/**
 * Adds and removes the ref policies of an environment that accepts only those, after its protection was set, so that
 * it accepts the refs `setup` intends; whether it changed any. An environment that accepts any ref has none to settle,
 * since GitHub dropped its policies with the change.
 */
const settleRefs = Effect.fnUntraced(function* (intended: IntendedEnvironment, actual: Option.Option<Environment>) {
  const gitHub = yield* GitHub;

  if (Option.isNone(intended.refs)) {
    return false;
  }

  const stored = yield* storedRefs(intended.name, actual);
  const changes = refChanges(intended.refs.value, stored);

  yield* Effect.forEach(
    changes.add,
    (policy) => {
      return gitHub.addRefPolicy(intended.name, policy);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  yield* Effect.forEach(
    changes.remove,
    (policy) => {
      return gitHub.removeRefPolicy(intended.name, policy.id);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return Array.isReadonlyArrayNonEmpty(changes.add) || Array.isReadonlyArrayNonEmpty(changes.remove);
});

/**
 * Makes one lane's environment what `setup` intends: its protection set where it differs (or the environment is
 * missing), then its custom ref policies added and removed. What it did, as a line for the admin; none where the
 * environment already was so.
 */
const settleEnvironment = (environments: readonly Environment[]) => {
  return Effect.fnUntraced(function* (intended: IntendedEnvironment) {
    const gitHub = yield* GitHub;
    const actual = environmentNamed(environments, intended.name);
    const reviewers = yield* reviewersOf(intended, actual);
    const protection = intendedProtection(intended, reviewers, actual);
    const differs = protectionDiffers(actual, protection);

    if (differs) {
      yield* gitHub.putEnvironment(intended.name, protection);
    }

    const refsChanged = yield* settleRefs(intended, actual);

    return Option.some(environmentSetUp(intended, protection)).pipe(
      Option.filter(() => {
        return differs || refsChanged;
      }),
    );
  });
};

/**
 * Makes each lane's environment what `setup` intends: the lines saying what it did, and the environments as they were
 * read before.
 */
const settleEnvironments = Effect.fnUntraced(function* (config: ReleaseConfig) {
  const gitHub = yield* GitHub;
  const defaultBranch = yield* gitHub.defaultBranch;
  const visibility = yield* gitHub.visibility;
  const environments = yield* gitHub.environments;

  const settled = yield* Effect.forEach(intendedEnvironments(config, defaultBranch, visibility === 'public'), settleEnvironment(environments), {
    concurrency: 1,
  });

  return {
    environments,
    lines: Array.getSomes(settled),
  };
});

/**
 * The environments of the Project's pull requests' lane instances with no active Deployment, by name.
 */
export const staleInstances = Effect.fnUntraced(function* (instance: Predicate.Predicate<string>, environments: readonly Environment[]) {
  const gitHub = yield* GitHub;

  const stale = yield* Effect.filter(
    Array.filter(environments, (environment) => {
      return instance(environment.name);
    }),
    (environment) => {
      return Effect.map(gitHub.deployments(environment.name), (deployments) => {
        return !Array.some(deployments, isActive);
      });
    },
  );

  return Array.map(stale, (environment) => {
    return environment.name;
  });
});

/**
 * Deletes the environments of the Project's lane instances with no active Deployment; what it did, one line each.
 */
const pruneInstances = Effect.fnUntraced(function* (config: ReleaseConfig, environments: readonly Environment[]) {
  const gitHub = yield* GitHub;
  const stale = yield* staleInstances(isLaneInstance(config), environments);

  return yield* Effect.forEach(
    stale,
    (name) => {
      return Effect.as(gitHub.deleteEnvironment(name), `Deleted the lane-instance environment \`${name}\`, which had no active Deployment.`);
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * Turns on immutable releases where they are off; what it did, none where they were on.
 */
const settleImmutableReleases = Effect.gen(function* () {
  const gitHub = yield* GitHub;
  const on = yield* gitHub.immutableReleases;

  if (on) {
    return Option.none<string>();
  }

  yield* gitHub.enableImmutableReleases;

  return Option.some('Turned on immutable releases.');
});

/**
 * The secrets the Project's jobs read that the repository lacks, each as a line naming it; release-kit never writes one.
 */
const missingSecrets = Effect.fnUntraced(function* (secrets: readonly string[]) {
  const gitHub = yield* GitHub;
  const present = yield* gitHub.secretNames;

  return Array.filterMap(secrets, (secret) => {
    if (Array.contains(present, secret)) {
      return Result.failVoid;
    }

    return Result.succeed(`The repository has no secret \`${secret}\`: add it as a repository or organization secret (release-kit never writes secrets).`);
  });
});

/**
 * The step that lets a Pages target deploy, where GitHub Pages is off or built from a branch, each as a line naming it;
 * `setup` never changes the Pages settings. None for a Project without a Pages target.
 */
const pagesSteps = Effect.fnUntraced(function* (config: ReleaseConfig) {
  if (!hasPagesTarget(config)) {
    return [];
  }

  const gitHub = yield* GitHub;
  const source = yield* gitHub.pagesSource;

  return pagesProblems(config, source);
});

/**
 * Writes the workflow this release of release-kit ships as the repository's copy ({@link WORKFLOW_COPY}), which the
 * thin workflows call, where it is missing or differs; what it did, none where the copy already was the one shipped.
 */
const settleWorkflowCopy = Effect.fnUntraced(function* (configFile: string) {
  const { root } = yield* repositoryWorkspaces(configFile);
  const shipped = yield* shippedWorkflow();
  const copy = yield* workflowCopy(root);

  if (Option.contains(copy, shipped)) {
    return Option.none<string>();
  }

  yield* writeWorkflowCopy(root, shipped);

  return Option.some(`Wrote the workflow the installed release-kit ships to \`${WORKFLOW_COPY}\`: commit it, and call it from the thin workflow as \`uses: ./${WORKFLOW_COPY}\`.`);
});

/**
 * `setup`: run by a repository admin with an admin's token, it makes the repository's settings what the Project's
 * configuration needs, and only where they differ, so a second run changes nothing: the copy of the workflow the thin
 * workflows call ({@link settleWorkflowCopy}), each lane's environment (the refs
 * it accepts and its required reviewers), immutable releases on, and the environments of pull requests' lane instances
 * with no active Deployment deleted. It names each secret the jobs read that is missing, never writing one, and the
 * step that turns GitHub Pages on with GitHub Actions as its source where a Pages target needs it. What it did, one
 * line each.
 */
export const repositorySetup = Effect.fn('repositorySetup')(function* (configFlag: string) {
  const { config, file } = yield* loadReleaseConfig(configFlag);
  const workflow = yield* settleWorkflowCopy(file);
  const settled = yield* settleEnvironments(config);
  const immutable = yield* settleImmutableReleases;
  const pruned = yield* pruneInstances(config, settled.environments);
  const secrets = yield* missingSecrets(requiredSecrets(config));
  const pages = yield* pagesSteps(config);

  return Array.match(Array.flatten([Option.toArray(workflow), settled.lines, Option.toArray(immutable), pruned, secrets, pages]), {
    onEmpty: Function.constant(["The repository's settings are already what `release-kit setup` makes."]),
    onNonEmpty: Function.identity,
  });
});
