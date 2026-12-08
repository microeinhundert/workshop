import { Array, Effect, Function, Result } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { staleInstances } from '#src/features/settings/lib/repository-setup.ts';
import { intendedEnvironments, isLaneInstance, requiredSecrets } from '#src/features/settings/model/intended-environments.ts';
import { type LaneApproval, laneApprovals } from '#src/features/settings/model/lane-approvals.ts';
import { settingsDrift } from '#src/features/settings/model/settings-drift.ts';
import { GitHub } from '#src/shared/api/github.ts';
import type { GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import type { Environment, Visibility } from '#src/shared/model/github-settings.ts';

/**
 * What the settings check found: how each target's lane is approved, and how the settings differ from what `setup`
 * makes, as far as the token could read them.
 */
export interface SettingsCheck {
  readonly approvals: readonly LaneApproval[];
  /**
   * A message for each setting that drifted from what `setup` makes.
   */
  readonly drift: readonly string[];
  /**
   * A message for each read the token was refused, whose settings the check left out.
   */
  readonly unread: readonly string[];
}

/**
 * A read that may be refused: its value, or the warning saying what release-kit could not read.
 */
type Attempted<Value> = Result.Result<Value, string>;

/**
 * What release-kit reads of the repository's settings, each read on its own.
 */
interface SettingsReads {
  readonly immutable: Attempted<boolean>;
  readonly repository: Attempted<{
    readonly defaultBranch: string;
    readonly environments: readonly Environment[];
    readonly visibility: Visibility;
  }>;
  readonly secrets: Attempted<readonly string[]>;
  readonly stale: Attempted<readonly string[]>;
}

/**
 * A read of the settings that may be refused, with what it reads for the warning that says so.
 */
const attempt = <Value, Requirements>(what: string, read: Effect.Effect<Value, GitHubRequestFailed, Requirements>) => {
  return Effect.map(Effect.result(read), (result) => {
    return Result.mapError(result, (failure) => {
      return `release-kit could not read ${what}: ${failure.message}`;
    });
  });
};

/**
 * Reads the repository's default branch, environments and visibility, which the environments are checked over.
 */
const readRepository = Effect.gen(function* () {
  const gitHub = yield* GitHub;

  return yield* attempt(
    "the repository's environments",
    Effect.all(
      {
        defaultBranch: gitHub.defaultBranch,
        environments: gitHub.environments,
        visibility: gitHub.visibility,
      },
      {
        concurrency: 1,
      },
    ),
  );
});

/**
 * Reads which of the Project's lane-instance environments have no active Deployment, none where the environments could
 * not be read.
 */
const readStale = (config: ReleaseConfig, repository: SettingsReads['repository']) => {
  return Result.match(repository, {
    onFailure: Function.constant(Effect.succeed(Result.succeed(Array.empty<string>()))),
    onSuccess: (read) => {
      return attempt("the lane instances' Deployments", staleInstances(isLaneInstance(config), read.environments));
    },
  });
};

/**
 * Reads the repository's settings, each read on its own so that a refused one leaves the others.
 */
const readSettings = Effect.fnUntraced(function* (config: ReleaseConfig) {
  const gitHub = yield* GitHub;
  const repository = yield* readRepository;
  const stale = yield* readStale(config, repository);
  const immutable = yield* attempt('whether immutable releases are on', gitHub.immutableReleases);
  const secrets = yield* attempt('the secrets', gitHub.secretNames);

  const reads: SettingsReads = {
    immutable,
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
  const intended = Result.match(reads.repository, {
    onFailure: Array.empty,
    onSuccess: (read) => {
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
      environments: Result.match(reads.repository, {
        onFailure: Array.empty,
        onSuccess: (read) => {
          return read.environments;
        },
      }),
      immutableReleases: Result.getOrElse(reads.immutable, Function.constTrue),
      secrets: Result.getOrElse(reads.secrets, Array.empty),
      staleInstances: Result.getOrElse(reads.stale, Array.empty),
    },
  );
};

/**
 * Reads the repository's settings with whatever token release-kit has (a maintainer's read-only one for `status`, the
 * workflow token for `plan`) and checks them against what `setup` makes, never failing: a setting the token may not
 * read is named in `unread` and left out of the check. Reviewers count as available on a public repository
 * only, which off GitHub Enterprise is where environments can have them.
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
    drift,
    unread: Array.getSomes([Result.getFailure(reads.repository), Result.getFailure(reads.immutable), Result.getFailure(reads.secrets), Result.getFailure(reads.stale)]),
  };

  return check;
});
