import { Array, Effect, Struct } from 'effect';

import type { LaneRelease } from '#src/features/plan/model/release-plan.ts';
import { GitHub } from '#src/shared/api/github.ts';

/**
 * The draft GitHub Releases on a tag.
 */
const draftsOn = Effect.fn('draftsOn')(function* (tag: string) {
  const gitHub = yield* GitHub;
  const found = yield* gitHub.releases(tag);

  return Array.filter(found, Struct.get('draft'));
});

/**
 * Publishes the draft GitHub Releases on a release's tag, with the latest badge or
 * without it; none where files are released with it, whose gate alone publishes the
 * draft both share. Probe: the drafts on the tag, so a second run publishes nothing.
 */
export const publishDrafts = Effect.fn('publishDrafts')(function* (release: LaneRelease, makeLatest: boolean) {
  if (release.withFiles === true) {
    return;
  }

  const gitHub = yield* GitHub;
  const drafts = yield* draftsOn(release.tag);

  yield* Effect.forEach(
    drafts,
    (draft) => {
      return gitHub.publishRelease(draft.id, {
        makeLatest,
        prerelease: release.prerelease,
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Deletes every draft GitHub Release on a release's tag, keeping the tag and any published release.
 */
export const deleteDrafts = Effect.fn('deleteDrafts')(function* (release: LaneRelease) {
  const gitHub = yield* GitHub;
  const drafts = yield* draftsOn(release.tag);

  yield* Effect.forEach(
    drafts,
    (draft) => {
      return gitHub.deleteRelease(draft.id);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});
