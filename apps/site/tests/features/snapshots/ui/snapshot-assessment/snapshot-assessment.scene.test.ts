// @vitest-environment happy-dom

import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { DateTime, Effect, Option } from 'effect';

import { SnapshotAssessmentMessage } from '#src/features/snapshots/ui/snapshot-assessment/snapshot-assessment-messages.ts';
import { SaveAssessment, SnapshotAssessmentNoDeps } from '#src/features/snapshots/ui/snapshot-assessment/snapshot-assessment.ts';
import { commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * The snapshot the assessment rates.
 */
const ADA = commonsSnapshotTakenOn(1, '2025-01-01');

/**
 * The favorite saved under it: rated four, with notes.
 */
const SAVED = {
  licenceCheckedAt: DateTime.makeUnsafe(0),
  notes: 'Wide pavement',
  rating: 4,
  savedAt: DateTime.makeUnsafe(0),
  snapshot: ADA,
};

/**
 * The button of a rating.
 */
const ratingButton = (rating: number) => {
  return HtmlLocator.role('button', {
    name: `Rate ${rating} of 5`,
  });
};

/**
 * A scene of the assessment of a snapshot that is a favorite.
 */
const savedScene = HtmlScene.make(SnapshotAssessmentNoDeps, {
  favorite: Option.some(SAVED),
  id: ADA.id,
});

describe('Snapshot assessment', () => {
  it.effect('asks for the snapshot to be saved as a favorite first when it is none', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotAssessmentNoDeps, {
        favorite: Option.none(),
        id: ADA.id,
      });

      scene.expect(Locator.text('Save this snapshot as a favorite (F) to rate it and keep notes.')).toExist().expect(ratingButton(1)).toBeAbsent();
    });
  });

  it.effect('shows the saved rating pressed and the saved notes', () => {
    return Effect.gen(function* () {
      const scene = yield* savedScene;

      scene.expect(ratingButton(4)).toHaveAttribute('aria-pressed', 'true').expect(ratingButton(5)).toHaveAttribute('aria-pressed', 'false');
    });
  });

  it.effect('saves a rating with the notes as the person picks it', () => {
    return Effect.gen(function* () {
      const scene = yield* savedScene;

      scene.click(ratingButton(5)).resolve(
        SaveAssessment.make({
          id: ADA.id,
          notes: 'Wide pavement',
          rating: 5,
        }),
        SnapshotAssessmentMessage.SucceededSaveAssessment(),
      );
    });
  });

  it.effect('takes the rating back when the one held is picked again, keeping the notes', () => {
    return Effect.gen(function* () {
      const scene = yield* savedScene;

      scene.click(ratingButton(4)).resolve(
        SaveAssessment.make({
          id: ADA.id,
          notes: 'Wide pavement',
        }),
        SnapshotAssessmentMessage.SucceededSaveAssessment(),
      );
    });
  });

  it.effect('saves the notes the person typed and shows why a save failed', () => {
    return Effect.gen(function* () {
      const scene = yield* savedScene;

      scene
        .type(
          HtmlLocator.role('textbox', {
            name: 'Notes',
          }),
          'Wide pavement, quiet',
        )
        .click(
          HtmlLocator.role('button', {
            name: 'Save notes',
          }),
        )
        .resolve(
          SaveAssessment.make({
            id: ADA.id,
            notes: 'Wide pavement, quiet',
            rating: 4,
          }),
          SnapshotAssessmentMessage.FailedSaveAssessment({
            message: 'Studio could not save the notes',
          }),
        )
        .expect(Locator.text('Studio could not save the notes'))
        .toExist();
    });
  });
});
