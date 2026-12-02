// @vitest-environment happy-dom

import { Form, FormEvents } from '@effect/ui-kit';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { InertPage } from '@microeinhundert/studio-ui/shared/ui/modal/inert-page.ts';
import { Effect } from 'effect';

import { SnapshotCollectionChoiceSchema } from '#src/features/snapshots/client/snapshot-collection-saves.ts';
import { SnapshotCollectionToolsEvents } from '#src/features/snapshots/ui/snapshot-collection-tools/snapshot-collection-tools-messages.ts';
import { SnapshotCollectionTools } from '#src/features/snapshots/ui/snapshot-collection-tools/snapshot-collection-tools.ts';
import { SUMMER, SUMMER_ID } from '#tests/helpers/snapshot-collection-fixtures.ts';

/**
 * The tools of the collection Summer streets.
 */
const toolsScene = HtmlScene.make(SnapshotCollectionTools, {
  collection: SUMMER,
});

/**
 * The submit of the rename form, as the kit's `Form` emits it.
 */
const SUBMITTED = FormEvents.Submitted({
  entries: [],
  fields: {},
});

/**
 * The button that opens the delete dialog.
 */
const DELETE = Locator.attr('id', 'delete-collection');

/**
 * The confirm choice of the delete dialog.
 */
const CONFIRM = Locator.attr('id', 'confirm-delete-collection');

/**
 * The keep choice of the delete dialog.
 */
const KEEP = Locator.attr('id', 'keep-collection');

/**
 * The text box of the collection's name.
 */
const NAME = HtmlLocator.label('Name');

/**
 * The mount that makes the page behind an open dialog inert.
 */
const INERT = InertPage({
  open: true,
});

/**
 * The dialog that asks before the collection is deleted.
 */
const ALERT = HtmlLocator.role('alertdialog');

describe('Snapshot collection tools scene', () => {
  it.effect('shows the name of the collection in a text box', () => {
    return Effect.gen(function* () {
      const scene = yield* toolsScene;

      scene.expect(NAME).toHaveValue('Summer streets');
    });
  });

  it.effect('asks in an alert dialog before it deletes the collection, and says the favorites stay', () => {
    return Effect.gen(function* () {
      const scene = yield* toolsScene;

      scene.click(DELETE).expectMount(INERT).expect(ALERT).toExist().expect(Locator.text('This deletes “Summer streets” and the 2 snapshots listed in it. Snapshots you saved as favorites stay in your favorites.')).toExist();
    });
  });

  it.effect('asks the page to delete the collection once the dialog is confirmed', () => {
    return Effect.gen(function* () {
      const scene = yield* toolsScene;

      scene
        .click(DELETE)
        .expectMount(INERT)
        .click(CONFIRM)
        .emitted(
          SnapshotCollectionToolsEvents.RequestedCollection({
            change: SnapshotCollectionChoiceSchema.cases.Delete.make({
              id: SUMMER_ID,
            }),
          }),
        );
    });
  });

  it.effect('asks the page for nothing when the collection is kept', () => {
    return Effect.gen(function* () {
      const scene = yield* toolsScene;

      scene.click(DELETE).expectMount(INERT).click(KEEP).expectNone();
    });
  });

  it.effect('asks the page to rename the collection to the name that was typed', () => {
    return Effect.gen(function* () {
      const scene = yield* toolsScene;

      scene
        .type(NAME, 'Long days')
        .childEmit(Form, SUMMER.name, SUBMITTED)
        .emitted(
          SnapshotCollectionToolsEvents.RequestedCollection({
            change: SnapshotCollectionChoiceSchema.cases.Rename.make({
              id: SUMMER_ID,
              name: 'Long days',
            }),
          }),
        );
    });
  });
});
