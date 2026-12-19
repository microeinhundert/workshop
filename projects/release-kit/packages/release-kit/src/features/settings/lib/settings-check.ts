import { Array, Effect, Function, Option, pipe, Result } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { staleInstances } from '#src/features/settings/lib/repository-setup.ts';
import { intendedEnvironmentNames, intendedEnvironments, isLaneInstance, requiredSecrets } from '#src/features/settings/model/intended-environments.ts';
import { type LaneApproval, laneApprovals } from '#src/features/settings/model/lane-approvals.ts';
import { hasPagesTarget, pagesProblems, settingsDrift } from '#src/features/settings/model/settings-drift.ts';
import { GitHub } from '#src/shared/api/github.ts';
import type { GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import type { Environment, PagesSource, Visibility } from '#src/shared/model/github-settings.ts';

/**
 * What the settings check found: how each target's lane is approved, and how the settings differ from what `setup`
 * makes, as far as the token could read them.
 */
interface SettingsCheck {
  readonly approvals: readonly LaneApproval[];
  /**
   * A message for each setting that drifted from what `setup` makes.
   */
  readonly drift: readonly string[];
  /**
   * A message for each read GitHub refused (403 or 404: a permission the token lacks, or a proxy that answers so),
   * naming the settings the check left out and why. Any other failed read fails the check.
   */
  readonly unread: readonly string[];
}

/**
 * A read that may be refused: its value, or the message naming the settings release-kit could not check.
 */
type Attempted<Value> = Result.Result<Value, string>;

/**
 * What release-kit reads of the repository's settings, each read on its own.
 */
interface SettingsReads {
  readonly environments: Attempted<readonly Environment[]>;
  readonly immutable: Attempted<boolean>;
  readonly pages: Attempted<Option.Option<PagesSource>>;
  readonly repository: Attempted<{
    readonly defaultBranch: string;
    readonly visibility: Visibility;
  }>;
  readonly secrets: Attempted<readonly string[]>;
  readonly stale: Attempted<readonly string[]>;
}

/**
 * The settings of a kind and their names, as a person reads them: `the secret \`NPM_TOKEN\``, `the environments
 * \`a\`, \`b\``, or the kind alone where none is named.
 */
const named = (kind: string, names: readonly string[]) => {
  return Array.match(names, {
    onEmpty: Function.constant(`the ${kind}s`),
    onNonEmpty: (given) => {
      const plural = given.length === 1 ? '' : 's';

      const quoted = Array.map(given, (name) => {
        return `\`${name}\``;
      });

      return `the ${kind}${plural} ${Array.join(quoted, ', ')}`;
    },
  });
};

/**
 * A read of the settings that may be refused, with the settings it checks and what it reads for the message that
 * says so; a failure that is no refusal (GitHub did not answer, an answer that cannot be read) fails the check.
 */
const attempt = <Value, Requirements>(unchecked: string, what: string, read: Effect.Effect<Value, GitHubRequestFailed, Requirements>) => {
  return read.pipe(
    Effect.map((value) => {
      return Result.succeed(value);
    }),
    Effect.catchReason('GitHubRequestFailed', 'GitHubRefused', (_refusal, failure) => {
      return Effect.succeed(Result.fail(`${unchecked}, since release-kit could not read ${what}: ${failure.message}`));
    }),
  );
};

/**
 * Reads the repository's default branch and visibility, which the environments are checked over and which decide
 * whether a lane's approval is its environment's reviewers.
 */
const readRepository = Effect.fnUntraced(function* (config: ReleaseConfig) {
  const gitHub = yield* GitHub;

  return yield* attempt(
    named('environment', intendedEnvironmentNames(config)),
    "the repository's default branch and visibility",
    Effect.all(
      {
        defaultBranch: gitHub.defaultBranch,
        visibility: gitHub.visibility,
      },
      {
        concurrency: 1,
      },
    ),
  );
});

/**
 * Reads the repository's environments, with their reviewers and the refs they accept.
 */
const readEnvironments = Effect.fnUntraced(function* (config: ReleaseConfig) {
  const gitHub = yield* GitHub;

  return yield* attempt(`${named('environment', intendedEnvironmentNames(config))} and stale pull request lane instances`, "the repository's environments", gitHub.environments);
});

/**
 * Reads which of the Project's lane-instance environments have no active Deployment, none where the environments could
 * not be read.
 */
const readStale = (config: ReleaseConfig, environments: SettingsReads['environments']) => {
  return Result.match(environments, {
    onFailure: Function.constant(pipe(Array.empty<string>(), Result.succeed, Effect.succeed)),
    onSuccess: (read) => {
      return attempt('stale pull request lane instances', "the lane instances' Deployments", staleInstances(isLaneInstance(config), read));
    },
  });
};

/**
 * Reads how GitHub Pages builds the repository's site, for a Project with a Pages target; nothing to read for another.
 */
const readPages = Effect.fnUntraced(function* (config: ReleaseConfig) {
  if (!hasPagesTarget(config)) {
    const nothing: Attempted<Option.Option<PagesSource>> = Result.succeed(Option.none());

    return nothing;
  }

  const gitHub = yield* GitHub;

  return yield* attempt('the GitHub Pages site', 'how GitHub Pages builds it', gitHub.pagesSource);
});

/**
 * Reads the repository's settings, each read on its own so that a refused one leaves the others.
 */
const readSettings = Effect.fnUntraced(function* (config: ReleaseConfig) {
  const gitHub = yield* GitHub;
  const repository = yield* readRepository(config);
  const environments = yield* readEnvironments(config);
  const stale = yield* readStale(config, environments);
  const immutable = yield* attempt('immutable releases', 'whether they are on', gitHub.immutableReleases);
  const secrets = yield* attempt(named('secret', requiredSecrets(config)), "the repository's secrets", gitHub.secretNames);
  const pages = yield* readPages(config);

  const reads: SettingsReads = {
    environments,
    immutable,
    pages,
    repository,
    secrets,
    stale,
  };

  return reads;
});

/**
 * How the settings read differ from what `setup` makes, leaving out what could not be read.
 */
const driftOf = (config: ReleaseConfig, reads: SettingsReads, reviewersAvailable: boolean) => {
  const intended = Result.match(Result.all([reads.repository, reads.environments]), {
    onFailure: Array.empty,
    onSuccess: ([read]) => {
      return intendedEnvironments(config, read.defaultBranch, reviewersAvailable);
    },
  });

  return settingsDrift(
    intended,
    Result.match(reads.secrets, {
      onFailure: Array.empty,
      onSuccess: () => {
        return requiredSecrets(config);
      },
    }),
    {
      environments: Result.getOrElse(reads.environments, Array.empty),
      immutableReleases: Result.getOrElse(reads.immutable, Function.constTrue),
      secrets: Result.getOrElse(reads.secrets, Array.empty),
      staleInstances: Result.getOrElse(reads.stale, Array.empty),
    },
  );
};

/**
 * Reads the repository's settings with whatever token release-kit has (a maintainer's read-only one for `status`, the
 * workflow token for `plan`) and checks them against what `setup` makes: a setting GitHub refuses to show the token is
 * named in `unread` and left out of the check, and any other failed read (no answer, an unreadable one) fails it.
 * Reviewers count as available on a public repository only, which off GitHub Enterprise is where environments can have
 * them.
 */
export const settingsCheck = Effect.fn('settingsCheck')(function* (config: ReleaseConfig) {
  const reads = yield* readSettings(config);

  const reviewersAvailable = Result.match(reads.repository, {
    onFailure: Function.constFalse,
    onSuccess: (read) => {
      return read.visibility === 'public';
    },
  });

  const drift = Array.map(driftOf(config, reads, reviewersAvailable), (found) => {
    return `GitHub settings drifted from what \`release-kit setup\` makes: ${found}.`;
  });

  const check: SettingsCheck = {
    approvals: laneApprovals(config, reviewersAvailable),
    drift: Array.appendAll(
      drift,
      Result.match(reads.pages, {
        onFailure: Array.empty,
        onSuccess: (source) => {
          return pagesProblems(config, source);
        },
      }),
    ),
    unread: Array.getSomes([Result.getFailure(reads.repository), Result.getFailure(reads.environments), Result.getFailure(reads.immutable), Result.getFailure(reads.secrets), Result.getFailure(reads.stale), Result.getFailure(reads.pages)]),
  };

  return check;
});
