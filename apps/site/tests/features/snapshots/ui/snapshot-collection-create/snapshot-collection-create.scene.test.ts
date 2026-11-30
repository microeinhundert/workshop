// @vitest-environment happy-dom

import { Form, FormEvents } from '@effect/ui-kit';
import { HtmlScene } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { SnapshotCollectionChoiceSchema } from '#src/features/snapshots/client/snapshot-collection-saves.ts';
import { SnapshotCollectionCreateEvents, SnapshotCollectionCreateMessage } from '#src/features/snapshots/ui/snapshot-collection-create/snapshot-collection-create-messages.ts';
import { MintCollectionId, SnapshotCollectionCreate } from '#src/features/snapshots/ui/snapshot-collection-create/snapshot-collection-create.ts';
import { AUTUMN_ID, WINTER_ID } from '#tests/helpers/snapshot-collection-fixtures.ts';

/**
 * A scene of the form while no collection is listed.
 */
const emptyForm = HtmlScene.make(SnapshotCollectionCreate, {
  listedIds: [],
});

/**
 * The submit of the form with a name typed in it, as the kit's `Form` emits it.
 */
const submitting = (name: string) => {
  return FormEvents.Submitted({
    entries: [['name', name]],
    fields: {
      name,
    },
  });
};

/**
 * The command that mints the id of the collection a name asks for.
 */
const minting = (name: string) => {
  return MintCollectionId.make({
    name,
  });
};

/**
 * The answer of the mint: the id it made, for the name.
 */
const minted = (id: typeof AUTUMN_ID, name: string) => {
  return SnapshotCollectionCreateMessage.CompletedMintCollectionId({
    id,
    name,
  });
};

/**
 * The form's request to make the collection of a name under an id.
 */
const requesting = (id: typeof AUTUMN_ID, name: string) => {
  return SnapshotCollectionCreateEvents.RequestedCollection({
    change: SnapshotCollectionChoiceSchema.cases.Create.make({
      id,
      name,
    }),
  });
};

describe('Snapshot collection create scene', () => {
  it.effect('mints the id of the collection when a name is first submitted, and asks the page to make it under that id', () => {
    return Effect.gen(function* () {
      const scene = yield* emptyForm;

      scene.childEmit(Form, submitting('Autumn')).expectExact(minting('Autumn')).resolve(MintCollectionId, minted(AUTUMN_ID, 'Autumn')).emitted(requesting(AUTUMN_ID, 'Autumn'));
    });
  });

  it.effect('asks for the same collection again, with no new id, when the same name is submitted again after a failed save', () => {
    return Effect.gen(function* () {
      const scene = yield* emptyForm;

      scene.childEmit(Form, submitting('Autumn')).resolve(MintCollectionId, minted(AUTUMN_ID, 'Autumn')).emitted(requesting(AUTUMN_ID, 'Autumn')).childEmit(Form, submitting('Autumn')).emitted(requesting(AUTUMN_ID, 'Autumn'));
    });
  });

  it.effect('mints one id when the name is submitted twice before the first mint answers', () => {
    return Effect.gen(function* () {
      const scene = yield* emptyForm;

      scene.childEmit(Form, submitting('Autumn')).expectExact(minting('Autumn')).childEmit(Form, submitting('Autumn')).resolve(MintCollectionId, minted(AUTUMN_ID, 'Autumn')).emitted(requesting(AUTUMN_ID, 'Autumn'));
    });
  });

  it.effect('mints a new id for another name than the one the id it holds was minted for', () => {
    return Effect.gen(function* () {
      const scene = yield* emptyForm;

      scene
        .childEmit(Form, submitting('Autumn'))
        .resolve(MintCollectionId, minted(AUTUMN_ID, 'Autumn'))
        .emitted(requesting(AUTUMN_ID, 'Autumn'))
        .childEmit(Form, submitting('Late autumn'))
        .expectExact(minting('Late autumn'))
        .resolve(MintCollectionId, minted(WINTER_ID, 'Late autumn'))
        .emitted(requesting(WINTER_ID, 'Late autumn'));
    });
  });

  it.effect('mints a new id once the collection of the id it holds is listed, which a save whose answer was lost made', () => {
    return Effect.gen(function* () {
      const scene = yield* emptyForm;

      scene
        .childEmit(Form, submitting('Autumn'))
        .resolve(MintCollectionId, minted(AUTUMN_ID, 'Autumn'))
        .emitted(requesting(AUTUMN_ID, 'Autumn'))
        .props({
          listedIds: [AUTUMN_ID],
        })
        .childEmit(Form, submitting('Autumn'))
        .expectExact(minting('Autumn'))
        .resolve(MintCollectionId, minted(WINTER_ID, 'Autumn'))
        .emitted(requesting(WINTER_ID, 'Autumn'));
    });
  });
});
