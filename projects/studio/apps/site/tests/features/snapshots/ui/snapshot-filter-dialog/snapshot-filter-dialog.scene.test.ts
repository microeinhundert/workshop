// @vitest-environment happy-dom

import { Dialog, DialogEvents, Form, FormEvents, RadioGroup, RadioGroupEvents, Select, SelectEvents } from '@effect/ui-kit';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { InertPage } from '@microeinhundert/studio-ui/shared/ui/modal/inert-page.ts';
import { Effect } from 'effect';

import { SnapshotFilterDialogEvents } from '#src/features/snapshots/ui/snapshot-filter-dialog/snapshot-filter-dialog-messages.ts';
import { SnapshotFilterDialog } from '#src/features/snapshots/ui/snapshot-filter-dialog/snapshot-filter-dialog.ts';
import { DEFAULT_SNAPSHOT_QUERY } from '#src/shared/model/snapshot-query.ts';

/**
 * The dialog over the default search, whose filters are not the saved defaults.
 */
const dialogScene = HtmlScene.make(SnapshotFilterDialog, {
  isSavedAsDefaults: false,
  query: DEFAULT_SNAPSHOT_QUERY,
});

/**
 * The button that opens the dialog.
 */
const OPEN = HtmlLocator.role('button', {
  name: 'Filters',
});

/**
 * What the dialog asks for when its trigger is pressed.
 */
const REQUESTED_OPEN = DialogEvents.RequestedOpen({
  triggerId: null,
});

/**
 * The mount that makes the page behind an open dialog inert.
 */
const INERT = InertPage({
  open: true,
});

/**
 * The filters' form, which only exists while the dialog is open.
 */
const FORM = HtmlLocator.role('search');

/**
 * A control of the filters, by the name its label gives it.
 */
const controlOf = (role: 'combobox' | 'searchbox', name: string) => {
  return HtmlLocator.role(role, {
    name,
  });
};

/**
 * The submit of the filters' form, as the kit's `Form` emits it.
 */
const SUBMITTED = FormEvents.Submitted({
  entries: [],
  fields: {},
});

/**
 * What the dialog asks of the page when `name` is set to `value`.
 */
const requested = (name: 'cameraModel' | 'minMegapixels' | 'scene' | 'text', value: string) => {
  return SnapshotFilterDialogEvents.RequestedFilter({
    name,
    value,
  });
};

describe('Snapshot filter dialog scene', () => {
  it.effect('shows only a button named "Filters" while it is closed', () => {
    return Effect.gen(function* () {
      const scene = yield* dialogScene;

      scene.expect(OPEN).toExist().expect(FORM).toBeAbsent();
    });
  });

  it.effect('opens a dialog with the whole search form, and makes the page behind it inert', () => {
    return Effect.gen(function* () {
      const scene = yield* dialogScene;

      scene
        .childEmit(Dialog, REQUESTED_OPEN)
        .expectMount(INERT)
        .expect(HtmlLocator.role('dialog'))
        .toExist()
        .expect(FORM)
        .toHaveAttributes({
          action: '/snapshots',
          'aria-label': 'Snapshot filters',
          method: 'get',
          novalidate: '',
        })
        .expect(Locator.text('Search and filters'))
        .toExist();
    });
  });

  it.effect('holds the free text, the scenes and every filter, each select with the label that names it', () => {
    return Effect.gen(function* () {
      const scene = yield* dialogScene;

      scene
        .childEmit(Dialog, REQUESTED_OPEN)
        .expectMount(INERT)
        .expect(controlOf('searchbox', 'Search'))
        .toExist()
        .expect(
          HtmlLocator.role('radiogroup', {
            name: 'Scenes',
          }),
        )
        .toExist()
        .expect(controlOf('combobox', 'Country'))
        .toExist()
        .expect(controlOf('combobox', 'Place'))
        .toExist()
        .expect(controlOf('combobox', 'Location evidence'))
        .toExist()
        .expect(controlOf('combobox', 'Licence'))
        .toExist()
        .expect(controlOf('combobox', 'Original size'))
        .toExist()
        .expect(controlOf('combobox', 'Orientation'))
        .toExist()
        .expect(controlOf('combobox', 'Aspect ratio'))
        .toExist()
        .expect(controlOf('combobox', 'Camera'))
        .toExist()
        .expect(controlOf('combobox', 'Setting'))
        .toExist()
        .expect(controlOf('combobox', 'Photos with no setting evidence'))
        .toExist()
        .expect(controlOf('combobox', 'Authenticity'))
        .toExist()
        .expect(controlOf('searchbox', 'Camera model'))
        .toExist();
    });
  });

  it.effect('shows the choice of each select on its trigger, even the one whose value is empty', () => {
    return Effect.gen(function* () {
      const scene = yield* dialogScene;

      scene.childEmit(Dialog, REQUESTED_OPEN).expectMount(INERT).expect(controlOf('combobox', 'Original size')).toHaveText('Any size').expect(controlOf('combobox', 'Orientation')).toHaveText('Any orientation');
    });
  });

  it.effect('asks the page to write the free text as it is typed', () => {
    return Effect.gen(function* () {
      const scene = yield* dialogScene;

      scene.childEmit(Dialog, REQUESTED_OPEN).expectMount(INERT).type(controlOf('searchbox', 'Search'), 'Biergarten').emitted(requested('text', 'Biergarten'));
    });
  });

  it.effect('asks the page to write the camera model as it is typed', () => {
    return Effect.gen(function* () {
      const scene = yield* dialogScene;

      scene.childEmit(Dialog, REQUESTED_OPEN).expectMount(INERT).type(controlOf('searchbox', 'Camera model'), 'X100V').emitted(requested('cameraModel', 'X100V'));
    });
  });

  it.effect('asks the page to write the scene of the chip that is picked', () => {
    return Effect.gen(function* () {
      const scene = yield* dialogScene;

      scene
        .childEmit(Dialog, REQUESTED_OPEN)
        .expectMount(INERT)
        .childEmit(
          RadioGroup,
          RadioGroupEvents.cases.Picked.make({
            value: 'gastronomy',
          }),
        )
        .emitted(requested('scene', 'gastronomy'));
    });
  });

  it.effect('asks the page to write the choice that is picked in a select', () => {
    return Effect.gen(function* () {
      const scene = yield* dialogScene;

      scene
        .childEmit(Dialog, REQUESTED_OPEN)
        .expectMount(INERT)
        .childEmit(
          Select,
          'minMegapixels',
          SelectEvents.Picked({
            reason: 'item-press',
            value: '6',
          }),
        )
        .emitted(requested('minMegapixels', '6'));
    });
  });

  it.effect('asks the page to take a filter back to its default when the choice with no value is picked', () => {
    return Effect.gen(function* () {
      const scene = yield* dialogScene;

      scene
        .childEmit(Dialog, REQUESTED_OPEN)
        .expectMount(INERT)
        .childEmit(
          Select,
          'minMegapixels',
          SelectEvents.Picked({
            reason: 'item-press',
            value: '~empty',
          }),
        )
        .emitted(requested('minMegapixels', ''));
    });
  });

  it.effect('asks the page to save the filters as the defaults', () => {
    return Effect.gen(function* () {
      const scene = yield* dialogScene;

      scene
        .childEmit(Dialog, REQUESTED_OPEN)
        .expectMount(INERT)
        .click(
          HtmlLocator.role('button', {
            name: 'Save as my defaults',
          }),
        )
        .emitted(SnapshotFilterDialogEvents.RequestedSaveDefaults());
    });
  });

  it.effect('rests the save button while the filters are the defaults already', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotFilterDialog, {
        isSavedAsDefaults: true,
        query: DEFAULT_SNAPSHOT_QUERY,
      });

      scene
        .childEmit(Dialog, REQUESTED_OPEN)
        .expectMount(INERT)
        .expect(
          HtmlLocator.role('button', {
            name: 'Saved as your defaults',
          }),
        )
        .toBeDisabled();
    });
  });

  it.effect('closes on Escape, with the page already showing the results', () => {
    return Effect.gen(function* () {
      const scene = yield* dialogScene;

      scene
        .childEmit(Dialog, REQUESTED_OPEN)
        .expectMount(INERT)
        .childEmit(
          Dialog,
          DialogEvents.RequestedClose({
            reason: 'escape-key',
          }),
        )
        .expect(FORM)
        .toBeAbsent()
        .expectNone();
    });
  });

  it.effect('closes when the form is submitted by "Show results" or Enter', () => {
    return Effect.gen(function* () {
      const scene = yield* dialogScene;

      scene.childEmit(Dialog, REQUESTED_OPEN).expectMount(INERT).childEmit(Form, SUBMITTED).expect(FORM).toBeAbsent().expectNone();
    });
  });

  it.effect('counts the filters that narrow the search on its button', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotFilterDialog, {
        isSavedAsDefaults: false,
        query: {
          ...DEFAULT_SNAPSHOT_QUERY,
          camera: 'phone',
          country: 'ES',
        },
      });

      scene
        .expect(Locator.text('2'))
        .toExist()
        .expect(
          HtmlLocator.role('button', {
            name: 'Filters 2 active',
          }),
        )
        .toExist();
    });
  });
});
