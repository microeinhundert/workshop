import { Router } from '@effect/ui';
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { statusOfRun } from '#src/features/snapshots/model/snapshot-assessment-runs.ts';
import { SnapshotsPageMessage } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { snapshotsPathChange } from '#src/pages/snapshots/snapshots-page/snapshots-page-queries.ts';
import { SnapshotsPageNoDeps } from '#src/pages/snapshots/snapshots-page/snapshots-page.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { ADA, ADA_ASSESSMENT, failedSaving, saved, saving } from '#tests/helpers/snapshot-choice-fixtures.ts';

/**
 * The message that asks the page to save Ada's rating and notes.
 */
const ASK_TO_SAVE = SnapshotsPageMessage.RequestedSaveAssessmentSnapshot({
  id: ADA.id,
  notes: 'Wide pavement',
  rating: 4,
});

/**
 * The page on its search, whose queries stay pending.
 */
const started = Effect.map(
  Story.make(SnapshotsPageNoDeps, {
    route: StudioRoute.Snapshots(),
  }),
  (story) => {
    return story.keepPending('collections').keepPending('favorites').keepPending('preferences').keepPending('rejections');
  },
);

describe('Snapshots page assessment saves', () => {
  it.effect('show the rating of a snapshot as saving until its save ends', () => {
    return Effect.gen(function* () {
      const story = yield* started;

      story.send(ASK_TO_SAVE);

      const during = statusOfRun(story.model.assessments, Option.some(ADA.id));

      story.resolve(saving(ADA_ASSESSMENT), saved(ADA_ASSESSMENT));

      assert.deepStrictEqual(
        [during.isSaving, statusOfRun(story.model.assessments, Option.some(ADA.id))],
        [
          true,
          {
            failure: Option.none(),
            isSaving: false,
          },
        ],
      );
    });
  });

  it.effect('show why the rating of a snapshot could not be saved once its save ends', () => {
    return Effect.gen(function* () {
      const story = yield* started;

      story.send(ASK_TO_SAVE).resolve(saving(ADA_ASSESSMENT), failedSaving(ADA_ASSESSMENT, 'Studio could not save the rating'));

      assert.deepStrictEqual(statusOfRun(story.model.assessments, Option.some(ADA.id)), {
        failure: Option.some('Studio could not save the rating'),
        isSaving: false,
      });
    });
  });

  it.effect('start a visit on a change of path, with no snapshot remembered, while a save of a rating keeps running', () => {
    return Effect.gen(function* () {
      const story = yield* started;

      story
        .send(
          SnapshotsPageMessage.OpenedSnapshot({
            id: ADA.id,
          }),
        )
        .resolve(
          Router.PatchSearch.make({
            history: 'replace',
            patch: {
              snapshot: ADA.id,
            },
            route: StudioRoute.Snapshots(),
            scroll: false,
          }),
          'navigated',
        )
        .keepPending('memberships')
        .send(ASK_TO_SAVE)
        .send(
          SnapshotsPageMessage.ChangedSnapshotsPath({
            path: '/snapshots/favorites',
          }),
        );

      assert.deepStrictEqual([story.model.shown, statusOfRun(story.model.assessments, Option.some(ADA.id)).isSaving], [Option.none(), true]);

      story.resolve(saving(ADA_ASSESSMENT), saved(ADA_ASSESSMENT));
    });
  });

  it('restart the path Subscription between the search and the favorites, but not on a change of search alone', () => {
    const search = snapshotsPathChange(StudioRoute.Snapshots());

    const searched = snapshotsPathChange(
      StudioRoute.Snapshots({
        search: {
          camera: 'phone',
        },
      }),
    );

    const favorites = snapshotsPathChange(StudioRoute.SnapshotFavorites());

    assert.deepStrictEqual([search.key === searched.key, search.key === favorites.key], [true, false]);
  });
});
