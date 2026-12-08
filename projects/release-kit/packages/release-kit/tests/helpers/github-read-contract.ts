import { assert } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array, Effect, FileSystem, Function, Option, Path, pipe, Schema, String } from 'effect';

import { GitHub } from '#src/shared/api/github.ts';
import type { GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import type { Deployment, GitHubRelease, TagRef } from '#src/shared/model/github-records.ts';
import { VisibilitySchema } from '#src/shared/model/github-settings.ts';
import type { WorldSettings } from '#tests/helpers/fake-world.ts';
import type { ContractCase } from '#tests/helpers/platform-contracts.ts';

/**
 * A case of the GitHub reads contract, with the file system a download writes to.
 */
export type GitHubCase = ContractCase<FileSystem.FileSystem | GitHub | Path.Path, GitHubRequestFailed>;

/**
 * A tag no repository has.
 */
const MISSING_TAG = 'release-kit-contract/never-tagged';

/**
 * An environment no repository deploys to.
 */
const MISSING_ENVIRONMENT = 'release-kit-contract/never-deployed';

/**
 * What a GitHub repository is known to hold: the facts each implementation is set up with. The live repository's facts
 * are not known ahead, so its contract holds the cases that need none.
 */
export interface GitHubFacts {
  readonly asset: Option.Option<KnownAsset>;
  readonly defaultBranch: Option.Option<string>;
  readonly deployment: Option.Option<Deployment>;
  readonly draft: Option.Option<GitHubRelease>;
  readonly pagesUrl: Option.Option<string>;
  /**
   * The repository's settings: its environments (with their reviewers and ref policies), whether immutable releases
   * are on, how GitHub Pages builds the site, the secrets' names, the visibility and the token's person.
   */
  readonly settings: Option.Option<WorldSettings>;
  readonly tag: Option.Option<TagRef>;
}

/**
 * A release asset a repository is known to hold: its release's id, its name and its contents.
 */
export interface KnownAsset {
  readonly contents: string;
  readonly name: string;
  readonly release: number;
}

/**
 * The cases every GitHub reads the same way, whatever the repository holds.
 */
const universalGitHubCases: readonly GitHubCase[] = [
  {
    check: Effect.gen(function* () {
      const gitHub = yield* GitHub;
      const tag = yield* gitHub.tag(MISSING_TAG);

      assertNone(tag);
    }),
    title: 'reads no tag of a name the repository lacks',
  },
  {
    check: Effect.gen(function* () {
      const gitHub = yield* GitHub;
      const releases = yield* gitHub.releases(MISSING_TAG);

      assert.deepStrictEqual(releases, []);
    }),
    title: 'reads no release on a tag the repository lacks',
  },
  {
    check: Effect.gen(function* () {
      const gitHub = yield* GitHub;
      const deployments = yield* gitHub.deployments(MISSING_ENVIRONMENT);

      assert.deepStrictEqual(deployments, []);
    }),
    title: 'reads no Deployment of an environment never deployed to',
  },
  {
    check: Effect.gen(function* () {
      const gitHub = yield* GitHub;
      const visibility = yield* gitHub.visibility;

      assert.isTrue(Schema.is(VisibilitySchema)(visibility));
    }),
    title: "reads the repository's visibility",
  },
  {
    check: Effect.gen(function* () {
      const gitHub = yield* GitHub;
      const branch = yield* gitHub.defaultBranch;

      assert.isTrue(String.isNonEmpty(branch));
    }),
    title: 'reads a default branch',
  },
  {
    check: Effect.gen(function* () {
      const gitHub = yield* GitHub;
      const repository = yield* gitHub.repository;

      assert.match(repository, /^[^/\s]+\/[^/\s]+$/u);
    }),
    title: 'names the repository as owner/name',
  },
];

/**
 * The case of a repository's known default branch.
 */
const defaultBranchCase = (branch: string): GitHubCase => {
  return {
    check: Effect.gen(function* () {
      const gitHub = yield* GitHub;
      const read = yield* gitHub.defaultBranch;

      assert.strictEqual(read, branch);
    }),
    title: 'reads the default branch',
  };
};

/**
 * The case of a repository's known tag.
 */
const tagCase = (tag: TagRef): GitHubCase => {
  return {
    check: Effect.gen(function* () {
      const gitHub = yield* GitHub;
      const read = yield* gitHub.tag(tag.name);

      assertSome(read, tag);
    }),
    title: 'reads a tag with its commit',
  };
};

/**
 * The case of a repository's known draft release.
 */
const draftCase = (draft: GitHubRelease): GitHubCase => {
  return {
    check: Effect.gen(function* () {
      const gitHub = yield* GitHub;
      const read = yield* gitHub.releases(draft.tag);

      assert.deepStrictEqual(read, [draft]);
    }),
    title: 'reads the draft release on a tag',
  };
};

/**
 * The case of a repository's known Deployment.
 */
const deploymentCase = (deployment: Deployment): GitHubCase => {
  return {
    check: Effect.gen(function* () {
      const gitHub = yield* GitHub;
      const read = yield* gitHub.deployments(deployment.environment);

      assert.deepStrictEqual(read, [deployment]);
    }),
    title: 'reads the Deployments of an environment with their statuses',
  };
};

/**
 * The case of a repository's known GitHub Pages site, built by GitHub Actions.
 */
const pagesUrlCase = (url: string): GitHubCase => {
  return {
    check: Effect.gen(function* () {
      const gitHub = yield* GitHub;
      const read = yield* gitHub.pagesUrl;
      const source = yield* gitHub.pagesSource;

      assert.strictEqual(read, url);
      assert.deepStrictEqual(source, Option.some('workflow'));
    }),
    title: 'reads the address GitHub Pages serves the repository at, and that GitHub Actions builds it',
  };
};

/**
 * The case of a repository's known release asset.
 */
const assetCase = (asset: KnownAsset): GitHubCase => {
  return {
    check: Effect.gen(function* () {
      const gitHub = yield* GitHub;
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* Effect.orDie(fileSystem.makeTempDirectoryScoped());
      const file = path.join(folder, asset.name);

      yield* gitHub.downloadAsset(asset.release, asset.name, file);
      const contents = yield* Effect.orDie(fileSystem.readFileString(file));

      assert.strictEqual(contents, asset.contents);
    }).pipe(Effect.scoped),
    title: "downloads a release asset's contents",
  };
};

/**
 * The cases of a repository's known environments: each with its reviewers, wait timer and ref policies, and the ref
 * policies of each read on their own.
 */
const environmentCases = (settings: WorldSettings): readonly GitHubCase[] => {
  return [
    {
      check: Effect.gen(function* () {
        const gitHub = yield* GitHub;
        const environments = yield* gitHub.environments;

        assert.deepStrictEqual(environments, settings.environments);
      }),
      title: 'reads the environments with their reviewers, wait timer and ref policies',
    },
    {
      check: Effect.forEach(
        settings.environments,
        (environment) => {
          return Effect.gen(function* () {
            const gitHub = yield* GitHub;
            const refs = yield* gitHub.refPolicies(environment.name);

            assert.deepStrictEqual(refs, environment.refs);
          });
        },
        {
          concurrency: 1,
          discard: true,
        },
      ),
      title: 'reads the ref policies of each environment',
    },
  ];
};

/**
 * The case of the known names of the secrets a repository's jobs can read.
 */
const secretNamesCase = (secrets: readonly string[]): GitHubCase => {
  return {
    check: Effect.gen(function* () {
      const gitHub = yield* GitHub;
      const names = yield* gitHub.secretNames;

      assert.deepStrictEqual(names, secrets);
    }),
    title: "reads the names of the secrets the repository's jobs can read",
  };
};

/**
 * The case of a settings read the token may not make: the secrets' names, which a job's workflow token may not list.
 * GitHub answers 403, and the read fails with `GitHubRequestFailed`, the failure the settings check
 * (`settings-check.ts`) leaves out of its check as unread rather than ending the command with.
 */
export const REFUSED_SECRETS_CASE: GitHubCase = {
  check: Effect.gen(function* () {
    const gitHub = yield* GitHub;
    const refused = yield* gitHub.secretNames.pipe(Effect.flip, Effect.orDie);

    assert.strictEqual(refused._tag, 'GitHubRequestFailed');
    assert.match(refused.message, /^GitHub answered 403\b/u);
  }),
  title: 'fails a read of the secrets the token may not list with the refusal the settings check leaves out',
};

/**
 * The cases of a repository's other known settings: immutable releases, how GitHub Pages builds the site and the
 * secrets' names, or the refusal of a token that may not list them.
 */
const repositorySettingsCases = (settings: WorldSettings): readonly GitHubCase[] => {
  return [
    {
      check: Effect.gen(function* () {
        const gitHub = yield* GitHub;
        const immutable = yield* gitHub.immutableReleases;
        const source = yield* gitHub.pagesSource;

        assert.deepStrictEqual([immutable, source], [settings.immutableReleases, settings.pages]);
      }),
      title: 'reads whether immutable releases are on and how GitHub Pages builds the site',
    },
    Option.match(settings.secrets, {
      onNone: Function.constant(REFUSED_SECRETS_CASE),
      onSome: secretNamesCase,
    }),
  ];
};

/**
 * The case of a repository's known visibility and token's person.
 */
const identityCase = (settings: WorldSettings): GitHubCase => {
  return {
    check: Effect.gen(function* () {
      const gitHub = yield* GitHub;
      const visibility = yield* gitHub.visibility;
      const viewer = yield* gitHub.viewer;

      assert.deepStrictEqual(
        [visibility, viewer],
        [
          settings.visibility,
          {
            id: settings.viewer,
            type: 'User',
          },
        ],
      );
    }),
    title: "reads the repository's visibility and the token's person",
  };
};

/**
 * The cases of a repository's known settings: each read answers what the settings hold.
 */
const settingsCases = (settings: WorldSettings): readonly GitHubCase[] => {
  return pipe(environmentCases(settings), Array.appendAll(repositorySettingsCases(settings)), Array.append(identityCase(settings)));
};

/**
 * The GitHub reads contract: the cases every implementation answers the same, then those of its facts.
 */
export const gitHubReadContract = (facts: GitHubFacts): readonly GitHubCase[] => {
  const factCases = Array.getSomes([
    Option.map(facts.defaultBranch, defaultBranchCase),
    Option.map(facts.tag, tagCase),
    Option.map(facts.draft, draftCase),
    Option.map(facts.deployment, deploymentCase),
    Option.map(facts.pagesUrl, pagesUrlCase),
    Option.map(facts.asset, assetCase),
  ]);

  const settings = Option.match(facts.settings, {
    onNone: Array.empty,
    onSome: settingsCases,
  });

  return Array.appendAll(universalGitHubCases, Array.appendAll(factCases, settings));
};
