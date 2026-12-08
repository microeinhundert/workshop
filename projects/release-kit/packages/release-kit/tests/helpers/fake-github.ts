import { Array, Option, Record, Result, Struct } from 'effect';

import type { GitHubPort } from '#src/shared/api/github.ts';
import { AssetAlreadyExists, TagAlreadyExists } from '#src/shared/model/github-failures.ts';
import type { AssetUpload, GitHubRelease, ReleaseDraft, TagRef } from '#src/shared/model/github-records.ts';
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
 * Creates a tag in the world, refusing one that is there.
 */
const createTag = (tag: TagRef) => {
  return (state: World) => {
    if (Record.has(state.tags, tag.name)) {
      return Result.fail(
        TagAlreadyExists.make({
          tag: tag.name,
        }),
      );
    }

    return Result.succeed(
      leaves(
        Struct.assign(state, {
          tags: Record.set(state.tags, tag.name, tag.commit),
        }),
      ),
    );
  };
};

/**
 * A release with an asset attached.
 */
const withAsset = (release: GitHubRelease, name: string) => {
  return Struct.assign(release, {
    assets: Array.append(release.assets, {
      name,
    }),
  });
};

/**
 * Whether the world's release of an id has an asset of a name.
 */
const hasAsset = (state: World, id: number, name: string) => {
  const release = Array.findFirst(state.releases, (candidate) => {
    return candidate.id === id;
  });

  return Option.exists(release, (found) => {
    return Array.some(found.assets, (asset) => {
      return asset.name === name;
    });
  });
};

/**
 * Attaches an asset to a world's release, refusing a name the release has; a release of another id gains nothing.
 */
const uploadAsset = (id: number, upload: AssetUpload) => {
  return (state: World) => {
    if (hasAsset(state, id, upload.name)) {
      return Result.fail(
        AssetAlreadyExists.make({
          asset: upload.name,
        }),
      );
    }

    const written: Written<{
      readonly name: string;
    }> = {
      answer: {
        name: upload.name,
      },
      state: Struct.assign(state, {
        releases: Array.map(state.releases, (candidate) => {
          if (candidate.id !== id) {
            return candidate;
          }

          return withAsset(candidate, upload.name);
        }),
      }),
    };

    return Result.succeed(written);
  };
};

/**
 * The world's tag of a name.
 */
const tagNamed = (name: string) => {
  return (state: World) => {
    return Option.map(Record.get(state.tags, name), (commit): TagRef => {
      return {
        commit,
        name,
      };
    });
  };
};

/**
 * The world's Deployments of an environment.
 */
const deploymentsOf = (environment: string) => {
  return (state: World) => {
    return Array.filter(state.deployments, (deployment) => {
      return deployment.environment === environment;
    });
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
 * GitHub over the world: tags, Releases (a second draft on a tag is accepted, as GitHub does) and Deployments.
 */
export const fakeGitHub = (world: FakeWorld): GitHubPort => {
  return {
    createRelease: (draft) => {
      return writeWorld(world, createRelease(draft));
    },
    createTag: (tag) => {
      return writeWorld(world, createTag(tag));
    },
    defaultBranch: readWorld(world, Struct.get('defaultBranch')),
    deployments: (environment) => {
      return readWorld(world, deploymentsOf(environment));
    },
    releases: (tag) => {
      return readWorld(world, releasesOn(tag));
    },
    tag: (name) => {
      return readWorld(world, tagNamed(name));
    },
    uploadAsset: (id, upload) => {
      return writeWorld(world, uploadAsset(id, upload));
    },
  };
};
