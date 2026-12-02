// @vitest-environment happy-dom

import { Dialog, DialogEvents } from '@effect/ui-kit';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { InertPage } from '@microeinhundert/studio-ui/shared/ui/modal/inert-page.ts';
import { Effect } from 'effect';

import { NO_SEARCH_NOTICES } from '#src/features/snapshots/model/snapshot-search-notices.ts';
import { SnapshotNoticesDialog } from '#src/features/snapshots/ui/snapshot-notices-dialog/snapshot-notices-dialog.ts';

/**
 * The dialog over a search with one provider that could not answer and two notes about itself.
 */
const dialogScene = HtmlScene.make(SnapshotNoticesDialog, {
  about: [
    {
      key: 'openverse',
      text: 'Openverse states no capture date.',
    },
    {
      key: 'budget',
      text: 'Filters may limit coverage.',
    },
  ],
  issues: [
    {
      key: 'flickr',
      text: 'Flickr is off in this Studio, so its photographs are not searched.',
    },
  ],
});

/**
 * The button that opens the dialog, named by how many notices there are.
 */
const OPEN = HtmlLocator.role('button', {
  name: 'Search notices (3)',
});

/**
 * The mount that makes the page behind an open dialog inert.
 */
const INERT = InertPage({
  open: true,
});

/**
 * What the dialog asks for when its trigger is pressed.
 */
const REQUESTED_OPEN = DialogEvents.RequestedOpen({
  triggerId: null,
});

/**
 * The dialog, which only exists while it is open.
 */
const DIALOG = HtmlLocator.role('dialog');

/**
 * A group of notices, by the name its list has.
 */
const groupOf = (name: string) => {
  return HtmlLocator.role('list', {
    name,
  });
};

describe('Snapshot notices dialog scene', () => {
  it.effect('shows only the button while it is closed', () => {
    return Effect.gen(function* () {
      const scene = yield* dialogScene;

      scene.expect(OPEN).toExist().expect(DIALOG).toBeAbsent();
    });
  });

  it.effect('shows no button while the search has no notice', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotNoticesDialog, NO_SEARCH_NOTICES);

      scene.expect(HtmlLocator.role('button')).toBeAbsent();
    });
  });

  it.effect('states the dialog it opens on its trigger', () => {
    return Effect.gen(function* () {
      const scene = yield* dialogScene;

      scene.expect(OPEN).toHaveAttributes({
        'aria-expanded': 'false',
        'aria-haspopup': 'dialog',
        id: 'open-snapshot-notices',
      });
    });
  });

  it.effect('stays closed when asked to open while the search has no notice', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotNoticesDialog, NO_SEARCH_NOTICES);

      scene.childEmit(Dialog, REQUESTED_OPEN).expect(DIALOG).toBeAbsent();
    });
  });

  it.effect('opens a dialog titled "About this search" and makes the page behind it inert', () => {
    return Effect.gen(function* () {
      const scene = yield* dialogScene;

      scene.childEmit(Dialog, REQUESTED_OPEN).expectMount(INERT).expect(DIALOG).toExist().expect(Locator.text('About this search')).toExist();
    });
  });

  it.effect('draws its title with the button that closes it', () => {
    return Effect.gen(function* () {
      const scene = yield* dialogScene;

      scene
        .childEmit(Dialog, REQUESTED_OPEN)
        .expectMount(INERT)
        .expect(
          HtmlLocator.role('heading', {
            name: 'About this search',
          }),
        )
        .toExist()
        .expect(
          HtmlLocator.role('button', {
            name: 'Close search notices',
          }),
        )
        .toExist();
    });
  });

  it.effect('lists the providers that could not answer, then the notes about the search', () => {
    return Effect.gen(function* () {
      const scene = yield* dialogScene;

      scene
        .childEmit(Dialog, REQUESTED_OPEN)
        .expectMount(INERT)
        .expect(groupOf('Providers that could not answer'))
        .toHaveText('Flickr is off in this Studio, so its photographs are not searched.')
        .expect(groupOf('Notes on this search'))
        .toHaveText('Openverse states no capture date.Filters may limit coverage.');
    });
  });

  it.effect('leaves out the group that has no notice', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotNoticesDialog, {
        ...NO_SEARCH_NOTICES,
        issues: [
          {
            key: 'flickr',
            text: 'Flickr is off in this Studio, so its photographs are not searched.',
          },
        ],
      });

      scene.childEmit(Dialog, REQUESTED_OPEN).expectMount(INERT).expect(groupOf('Notes on this search')).toBeAbsent();
    });
  });

  it.effect('closes on Escape', () => {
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
        .expect(DIALOG)
        .toBeAbsent();
    });
  });
});
