import { Array, Effect, Function, Option, Record, Result, Struct } from 'effect';

import type { GitHubPort } from '#src/shared/api/github.ts';
import { AssetAlreadyExists, GitHubNotAsExpected, GitHubRequestFailed, TagAlreadyExists } from '#src/shared/model/github-failures.ts';
import type { AssetUpload, GitHubRelease, PullRequest, PullRequestDraft, PullRequestText, ReleaseAsset, ReleaseDraft, TagRef } from '#src/shared/model/github-records.ts';
import { fakeApproval } from '#tests/helpers/fake-approval.ts';
import { fakeSettings } from '#tests/helpers/fake-settings.ts';
import { fakePagesGitHub } from '#tests/helpers/fake-site.ts';
import { type FakeWorld, leaves, nextId, readWorld, type World, writeWorld, type Written } from '#tests/helpers/fake-world.ts';
import { uploadedAsset } from '#tests/helpers/release-assets.ts';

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

    const asset = uploadedAsset(state.releases, id, upload.name);

    const written: Written<ReleaseAsset> = {
      answer: asset,
      state: Struct.assign(state, {
        releases: Array.map(state.releases, (candidate) => {
          if (candidate.id !== id) {
            return candidate;
          }

          return Struct.assign(candidate, {
            assets: Array.append(candidate.assets, asset),
          });
        }),
      }),
    };

    return Result.succeed(written);
  };
};

/**
 * Deletes an asset of the world's releases by its id; one that is gone leaves them as they are.
 */
const deleteAsset = (id: number) => {
  return (state: World) => {
    return Result.succeed(
      leaves(
        Struct.assign(state, {
          releases: Array.map(state.releases, (release) => {
            return Struct.assign(release, {
              assets: Array.filter(release.assets, (asset) => {
                return asset.id !== id;
              }),
            });
          }),
        }),
      ),
    );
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
 * Opens a pull request in the world, numbered as GitHub numbers it.
 */
const createPullRequest = (draft: PullRequestDraft) => {
  return (state: World) => {
    const numbered = nextId(state);

    const pullRequest: PullRequest = Struct.assign(draft, {
      number: numbered.answer,
    });

    const written: Written<PullRequest> = {
      answer: pullRequest,
      state: Struct.assign(numbered.state, {
        pullRequests: Array.append(numbered.state.pullRequests, pullRequest),
      }),
    };

    return Result.succeed(written);
  };
};

/**
 * The world's open pull request of a number, failing where none is open, as GitHub answers 404.
 */
const requireOpenPullRequest = (state: World, number: number) => {
  const found = Array.findFirst(state.pullRequests, (candidate) => {
    return candidate.number === number;
  });

  return Result.fromOption(found, () => {
    return GitHubRequestFailed.make({
      fix: 'Open the pull request again, then run release-kit again.',
      message: `GitHub has no open pull request #${number}.`,
      reason: GitHubNotAsExpected.make({}),
    });
  });
};

/**
 * Sets the title and body of the world's open pull request of a number.
 */
const updatePullRequest = (number: number, text: PullRequestText) => {
  return (state: World) => {
    return Result.map(requireOpenPullRequest(state, number), (current): Written<PullRequest> => {
      const updated = Struct.assign(current, text);

      return {
        answer: updated,
        state: Struct.assign(state, {
          pullRequests: Array.map(state.pullRequests, (candidate) => {
            if (candidate.number !== number) {
              return candidate;
            }

            return updated;
          }),
        }),
      };
    });
  };
};

/**
 * Closes the world's open pull request of a number, its body set to the text that says why: it leaves the open ones
 * for the closed ones.
 */
const closePullRequest = (number: number, body: string) => {
  return (state: World) => {
    return Result.map(requireOpenPullRequest(state, number), (current): Written<PullRequest> => {
      const closed = Struct.assign(current, {
        body,
      });

      return {
        answer: closed,
        state: Struct.assign(state, {
          closedPullRequests: Array.append(state.closedPullRequests, closed),
          pullRequests: Array.filter(state.pullRequests, (candidate) => {
            return candidate.number !== number;
          }),
        }),
      };
    });
  };
};

/**
 * The world's open pull requests from a branch.
 */
const pullRequestsFrom = (head: string) => {
  return (state: World) => {
    return Array.filter(state.pullRequests, (pullRequest) => {
      return pullRequest.head === head;
    });
  };
};

/**
 * GitHub's pull requests over the world.
 */
const fakePullRequests = (world: FakeWorld): Pick<GitHubPort, 'closePullRequest' | 'createPullRequest' | 'openPullRequests' | 'updatePullRequest'> => {
  return {
    closePullRequest: (number, body) => {
      return writeWorld(world, closePullRequest(number, body));
    },
    createPullRequest: (draft) => {
      return writeWorld(world, createPullRequest(draft));
    },
    openPullRequests: (head) => {
      return readWorld(world, pullRequestsFrom(head));
    },
    updatePullRequest: (number, text) => {
      return writeWorld(world, updatePullRequest(number, text));
    },
  };
};

/**
 * GitHub's release assets over the world, an upload reported as one piece once it is made.
 */
const fakeAssets = (world: FakeWorld): Pick<GitHubPort, 'deleteAsset' | 'uploadAsset'> => {
  return {
    deleteAsset: (asset) => {
      return writeWorld(world, deleteAsset(asset));
    },
    uploadAsset: (id, upload, onProgress = Function.constant(Effect.void)) => {
      return Effect.tap(writeWorld(world, uploadAsset(id, upload)), ({ size }) => {
        return onProgress({
          sent: size,
          size,
        });
      });
    },
  };
};

/**
 * GitHub over the world: pull requests, tags, Releases (a second draft on a tag is accepted, as GitHub does),
 * Deployments (newest first, with `auto_inactive`), workflow runs, manual runs and the Pages configuration.
 */
export const fakeGitHub = (world: FakeWorld): GitHubPort => {
  return {
    ...fakeAssets(world),
    ...fakeApproval(world),
    ...fakePullRequests(world),
    ...fakeSettings(world),
    ...fakePagesGitHub(world),
    createRelease: (draft) => {
      return writeWorld(world, createRelease(draft));
    },
    createTag: (tag) => {
      return writeWorld(world, createTag(tag));
    },
    defaultBranch: readWorld(world, Struct.get('defaultBranch')),
    releases: (tag) => {
      return readWorld(world, releasesOn(tag));
    },
    repository: readWorld(world, Struct.get('repository')),
    tag: (name) => {
      return readWorld(world, tagNamed(name));
    },
  };
};
