import { assert } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array, Effect, FileSystem, Option, Path, String } from 'effect';

import { GitHub } from '#src/shared/api/github.ts';
import type { GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import type { Deployment, GitHubRelease, TagRef } from '#src/shared/model/github-records.ts';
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
      const branch = yield* gitHub.defaultBranch;

      assert.isTrue(String.isNonEmpty(branch));
    }),
    title: 'reads a default branch',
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

  return Array.appendAll(universalGitHubCases, factCases);
};
