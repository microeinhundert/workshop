// @vitest-environment happy-dom

import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { DateTime, Effect, Option } from 'effect';

import type { SnapshotAssessmentStatus } from '#src/features/snapshots/model/snapshot-choices.ts';
import { SnapshotAssessmentEvents } from '#src/features/snapshots/ui/snapshot-assessment/snapshot-assessment-messages.ts';
import { SnapshotAssessment } from '#src/features/snapshots/ui/snapshot-assessment/snapshot-assessment.ts';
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
 * How the last save stands while none runs and none failed.
 */
const IDLE: SnapshotAssessmentStatus = {
  failure: Option.none(),
  isSaving: false,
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
 * A scene of the assessment of a snapshot that is a favorite, whose last save stands as given.
 */
const savedScene = (status: SnapshotAssessmentStatus) => {
  return HtmlScene.make(SnapshotAssessment, {
    id: ADA.id,
    initialFavorite: Option.some(SAVED),
    status,
  });
};

describe('Snapshot assessment scene', () => {
  it.effect('asks for the snapshot to be saved as a favorite first when it is none', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotAssessment, {
        id: ADA.id,
        initialFavorite: Option.none(),
        status: IDLE,
      });

      scene.expect(Locator.text('Save this snapshot as a favorite (F) to rate it and keep notes.')).toExist().expect(ratingButton(1)).toBeAbsent();
    });
  });

  it.effect('shows the saved rating pressed and the saved notes', () => {
    return Effect.gen(function* () {
      const scene = yield* savedScene(IDLE);

      scene.expect(ratingButton(4)).toHaveAttribute('aria-pressed', 'true').expect(ratingButton(5)).toHaveAttribute('aria-pressed', 'false');
    });
  });

  it.effect('asks its page to save a rating with the notes as the person picks it', () => {
    return Effect.gen(function* () {
      const scene = yield* savedScene(IDLE);

      scene.click(ratingButton(5)).emitted(
        SnapshotAssessmentEvents.RequestedSave({
          notes: 'Wide pavement',
          rating: 5,
        }),
      );
    });
  });

  it.effect('asks its page to save the notes without a rating when the one held is picked again', () => {
    return Effect.gen(function* () {
      const scene = yield* savedScene(IDLE);

      scene.click(ratingButton(4)).emitted(
        SnapshotAssessmentEvents.RequestedSave({
          notes: 'Wide pavement',
        }),
      );
    });
  });

  it.effect('asks its page to save the notes the person typed', () => {
    return Effect.gen(function* () {
      const scene = yield* savedScene(IDLE);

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
        .emitted(
          SnapshotAssessmentEvents.RequestedSave({
            notes: 'Wide pavement, quiet',
            rating: 4,
          }),
        );
    });
  });

  it.effect('says that a save is under way', () => {
    return Effect.gen(function* () {
      const scene = yield* savedScene({
        failure: Option.none(),
        isSaving: true,
      });

      scene.expect(Locator.text('Saving…')).toExist();
    });
  });

  it.effect('says why the last save failed', () => {
    return Effect.gen(function* () {
      const scene = yield* savedScene({
        failure: Option.some('Studio could not save the notes'),
        isSaving: false,
      });

      scene.expect(Locator.text('Studio could not save the notes')).toExist();
    });
  });
});
