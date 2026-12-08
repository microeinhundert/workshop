import { assert } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array, Effect, Option, Record, String } from 'effect';

import { Git } from '#src/shared/api/git.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { Npm } from '#src/shared/api/npm.ts';
import type { GitCommandFailed } from '#src/shared/model/git-failures.ts';
import type { GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import type { Deployment, GitHubRelease, TagRef } from '#src/shared/model/github-records.ts';
import type { NpmCommandFailed } from '#src/shared/model/npm-failures.ts';
import type { RegistryVersion } from '#src/shared/model/npm-records.ts';

/**
 * One case of a contract: its title and the check it runs against a service, failing as the service's reads fail.
 */
export interface ContractCase<Service, Failure> {
  readonly check: Effect.Effect<void, Failure, Service>;
  readonly title: string;
}

/**
 * A case of the GitHub reads contract.
 */
export type GitHubCase = ContractCase<GitHub, GitHubRequestFailed>;

/**
 * A case of the npm reads contract.
 */
export type NpmCase = ContractCase<Npm, NpmCommandFailed>;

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
  readonly defaultBranch: Option.Option<string>;
  readonly deployment: Option.Option<Deployment>;
  readonly draft: Option.Option<GitHubRelease>;
  readonly tag: Option.Option<TagRef>;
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
 * The GitHub reads contract: the cases every implementation answers the same, then those of its facts.
 */
export const gitHubReadContract = (facts: GitHubFacts): readonly GitHubCase[] => {
  const factCases = Array.getSomes([Option.map(facts.defaultBranch, defaultBranchCase), Option.map(facts.tag, tagCase), Option.map(facts.draft, draftCase), Option.map(facts.deployment, deploymentCase)]);

  return Array.appendAll(universalGitHubCases, factCases);
};

/**
 * A package name no registry has.
 */
export const MISSING_PACKAGE = 'release-kit-contract-never-published';

/**
 * What a registry is known to hold of one package: a published version with what it reads as, and a dist-tag.
 */
export interface NpmFacts {
  /**
   * A dist-tag of the package.
   */
  readonly distTag: string;
  /**
   * The version the dist-tag points at, where that is known ahead (not on the live registry, where it moves).
   */
  readonly distTagVersion: Option.Option<string>;
  readonly name: string;
  readonly published: RegistryVersion;
}

/**
 * The case of a package's dist-tags.
 */
const distTagsCase = (facts: NpmFacts): NpmCase => {
  return {
    check: Effect.gen(function* () {
      const npm = yield* Npm;
      const tags = yield* npm.distTags(facts.name);
      const missing = yield* npm.distTags(MISSING_PACKAGE);
      const pointed = Record.get(tags, facts.distTag);

      assert.isTrue(Option.isSome(pointed));

      if (Option.isSome(facts.distTagVersion)) {
        assertSome(pointed, facts.distTagVersion.value);
      }

      assert.deepStrictEqual(missing, {});
    }),
    title: 'reads the dist-tags, none of a package the registry lacks',
  };
};

/**
 * The npm registry reads contract over HTTP, the reads that need no npm credentials and no command line: a published
 * version, the published versions, the dist-tags, and none of each for a package the registry lacks.
 */
export const npmReadContract = (facts: NpmFacts): readonly NpmCase[] => {
  return [
    {
      check: Effect.gen(function* () {
        const npm = yield* Npm;
        const read = yield* npm.version(facts.name, facts.published.version);

        assertSome(read, facts.published);
      }),
      title: 'reads a published version with the commit it records',
    },
    {
      check: Effect.gen(function* () {
        const npm = yield* Npm;
        const published = yield* npm.published(facts.name);
        const missing = yield* npm.published(MISSING_PACKAGE);

        assert.include(published, facts.published.version);
        assert.deepStrictEqual(missing, []);
      }),
      title: 'reads the published versions, none of a package the registry lacks',
    },
    distTagsCase(facts),
  ];
};

/**
 * What a checkout is known to hold, the same in every implementation: a released commit holding `CHANGELOG.md` as
 * {@link RELEASED_CHANGELOG}, tagged `widgets@1.0.0`, and the commit checked out on top of it, tagged `widgets@1.0.1`,
 * which rewrote `CHANGELOG.md` and added `src/index.ts`; and a folder outside every checkout. Only the folders and the
 * commits' ids differ.
 */
export interface GitFacts {
  readonly head: string;
  /**
   * A folder that is no git checkout.
   */
  readonly outside: string;
  readonly released: string;
  readonly root: string;
}

/**
 * The released commit's `CHANGELOG.md`.
 */
export const RELEASED_CHANGELOG = '# @acme/widgets\n\n## 1.0.0\n';

/**
 * The checked-out commit's `CHANGELOG.md`.
 */
export const CHANGED_CHANGELOG = '# @acme/widgets\n\n## 1.0.1\n\n## 1.0.0\n';

/**
 * The checked-out commit's `src/index.ts`.
 */
export const CHANGED_SOURCE = 'export const widget = 2;\n';

/**
 * A case of the git reads contract: its title and the check it runs against a checkout of the given facts.
 */
export interface GitCase {
  readonly check: (facts: GitFacts) => Effect.Effect<void, GitCommandFailed, Git>;
  readonly title: string;
}

/**
 * A revision no checkout holds.
 */
const MISSING_REVISION = 'origin/missing';

/**
 * The git reads contract over a checkout of {@link GitFacts}: the commit checked out, the tags since a release, and
 * what `plan`'s notices and `check` read, a file a revision lacks reading as none and a revision the checkout lacks
 * failing.
 */
export const GIT_READ_CONTRACT: readonly GitCase[] = [
  {
    check: Effect.fnUntraced(function* (facts: GitFacts) {
      const git = yield* Git;
      const head = yield* git.head;

      assert.strictEqual(head, facts.head);
    }),
    title: 'reads the commit checked out',
  },
  {
    check: Effect.fnUntraced(function* () {
      const git = yield* Git;
      const since = yield* git.tagsSince('widgets@*', 'widgets@1.0.0');
      const missing = yield* git.tagsSince('widgets@*', 'widgets@0.0.0').pipe(Effect.flip, Effect.orDie);

      assert.deepStrictEqual(since, ['widgets@1.0.1']);
      assert.strictEqual(missing._tag, 'GitCommandFailed');
    }),
    title: 'lists the tags the checkout reaches since a tag, and fails for a tag the checkout lacks',
  },
  {
    check: Effect.fnUntraced(function* (facts: GitFacts) {
      const git = yield* Git;
      const found = yield* git.nearestTag(facts.root, 'widgets@*');
      const none = yield* git.nearestTag(facts.root, 'gadgets@*');

      assert.deepStrictEqual([found, none], [Option.some('widgets@1.0.1'), Option.none()]);
    }),
    title: 'finds the nearest tag a pattern matches, none where no tag matches',
  },
  {
    check: Effect.fnUntraced(function* (facts: GitFacts) {
      const git = yield* Git;
      const base = yield* git.mergeBase(facts.root, 'widgets@1.0.0');
      const missing = yield* git.mergeBase(facts.root, MISSING_REVISION).pipe(Effect.flip, Effect.orDie);

      assert.strictEqual(base, facts.released);
      assert.include(missing.message, `\`${MISSING_REVISION}\``);
    }),
    title: 'finds the merge base of a tag, and fails naming a revision the checkout lacks',
  },
  {
    check: Effect.fnUntraced(function* (facts: GitFacts) {
      const git = yield* Git;
      const changed = yield* git.changedPaths(facts.root, facts.released);

      assert.deepStrictEqual(Array.sort(changed, String.Order), ['CHANGELOG.md', 'src/index.ts']);
    }),
    title: 'lists the files changed since a commit',
  },
  {
    check: Effect.fnUntraced(function* (facts: GitFacts) {
      const git = yield* Git;
      const before = yield* git.fileAt(facts.root, facts.released, 'CHANGELOG.md');
      const after = yield* git.fileAt(facts.root, 'HEAD', 'CHANGELOG.md');
      const added = yield* git.fileAt(facts.root, facts.released, 'src/index.ts');

      assert.deepStrictEqual([before, after, added], [Option.some(RELEASED_CHANGELOG), Option.some(CHANGED_CHANGELOG), Option.none()]);
    }),
    title: "reads a file's text at a revision, none where the revision does not hold it",
  },
  {
    check: Effect.fnUntraced(function* (facts: GitFacts) {
      const git = yield* Git;
      const failure = yield* git.fileAt(facts.root, MISSING_REVISION, 'CHANGELOG.md').pipe(Effect.flip, Effect.orDie);

      assert.strictEqual(failure._tag, 'GitCommandFailed');
      assert.include(failure.message, MISSING_REVISION);
    }),
    title: 'fails a file read at a revision the checkout lacks, rather than reading it as absent',
  },
  {
    check: Effect.fnUntraced(function* (facts: GitFacts) {
      const git = yield* Git;
      const tag = yield* git.nearestTag(facts.outside, 'widgets@*').pipe(Effect.flip, Effect.orDie);
      const base = yield* git.mergeBase(facts.outside, 'widgets@1.0.0').pipe(Effect.flip, Effect.orDie);
      const changed = yield* git.changedPaths(facts.outside, facts.released).pipe(Effect.flip, Effect.orDie);
      const file = yield* git.fileAt(facts.outside, 'HEAD', 'CHANGELOG.md').pipe(Effect.flip, Effect.orDie);

      assert.deepStrictEqual([tag._tag, base._tag, changed._tag, file._tag], ['GitCommandFailed', 'GitCommandFailed', 'GitCommandFailed', 'GitCommandFailed']);
    }),
    title: 'fails every history read outside a checkout, so that no folder git cannot read reads as one without a tag',
  },
];
