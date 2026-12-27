import { Array, Option, Result, Struct } from 'effect';

import type { GitHubPort } from '#src/shared/api/github.ts';
import { GitHubNotAsExpected, GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import type { GitHubRelease, ReleaseDraft, ReleasePublication } from '#src/shared/model/github-records.ts';
import { type FakeWorld, leaves, nextId, readWorld, type World, writeWorld, type Written } from '#tests/helpers/fake-world.ts';

/**
 * Creates a GitHub Release in the world, a second draft on a tag included, as GitHub does.
 */
const createRelease = (draft: ReleaseDraft) => {
  return (state: World) => {
    const numbered = nextId(state);

    const release: GitHubRelease = {
      assets: [],
      body: draft.body,
      draft: draft.draft,
      id: numbered.answer,
      name: draft.name,
      prerelease: draft.prerelease,
      tag: draft.tag,
    };

    const written: Written<GitHubRelease> = {
      answer: release,
      state: Struct.assign(numbered.state, {
        releases: Array.append(numbered.state.releases, release),
      }),
    };

    return Result.succeed(written);
  };
};

/**
 * The world's GitHub Releases on a tag.
 */
const releasesOn = (tag: string) => {
  return (state: World) => {
    return Array.filter(state.releases, (release) => {
      return release.tag === tag;
    });
  };
};

/**
 * Deletes a world's release; its tag stays.
 */
const deleteRelease = (id: number) => {
  return (state: World) => {
    return Result.succeed(
      leaves(
        Struct.assign(state, {
          releases: Array.filter(state.releases, (release) => {
            return release.id !== id;
          }),
        }),
      ),
    );
  };
};

/**
 * The releases with the one of the same id replaced.
 */
const replaced = (releases: readonly GitHubRelease[], replacement: GitHubRelease) => {
  return Array.map(releases, (release) => {
    if (release.id !== replacement.id) {
      return release;
    }

    return replacement;
  });
};

/**
 * Publishes a world's draft release with its prerelease flag, making it the latest where asked.
 */
const publishRelease = (id: number, publication: ReleasePublication) => {
  return (state: World) => {
    const found = Array.findFirst(state.releases, (release) => {
      return release.id === id;
    });

    if (Option.isNone(found)) {
      return Result.fail(
        GitHubRequestFailed.make({
          fix: 'Publish a release that exists.',
          message: `The world has no release ${id}.`,
          reason: GitHubNotAsExpected.make({}),
        }),
      );
    }

    const published = Struct.assign(found.value, {
      draft: false,
      prerelease: publication.prerelease,
    });

    const written: Written<GitHubRelease> = {
      answer: published,
      state: Struct.assign(state, {
        latest: publication.makeLatest ? Option.some(id) : state.latest,
        releases: replaced(state.releases, published),
      }),
    };

    return Result.succeed(written);
  };
};

/**
 * GitHub's releases over the world: a second draft on a tag is accepted, as GitHub does, and a published one claims
 * the latest where asked.
 */
export const fakeReleases = (world: FakeWorld): Pick<GitHubPort, 'createRelease' | 'deleteRelease' | 'publishRelease' | 'releases'> => {
  return {
    createRelease: (draft) => {
      return writeWorld(world, createRelease(draft));
    },
    deleteRelease: (id) => {
      return writeWorld(world, deleteRelease(id));
    },
    publishRelease: (id, publication) => {
      return writeWorld(world, publishRelease(id, publication));
    },
    releases: (tag) => {
      return readWorld(world, releasesOn(tag));
    },
  };
};
