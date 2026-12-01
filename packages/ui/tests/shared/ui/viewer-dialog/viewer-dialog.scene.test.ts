// @vitest-environment happy-dom

import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Effect, Function, Schema } from 'effect';

import { InertPage } from '#src/shared/ui/modal/inert-page.ts';
import { Modal } from '#src/shared/ui/modal/modal.ts';
import { ViewerDialog } from '#src/shared/ui/viewer-dialog/viewer-dialog.ts';

/**
 * What the page hears: its viewer asked to close.
 */
const PageMessage = UiSchema.TaggedEnum({
  RequestedCloseViewer: {},
});

/**
 * A page whose viewer is open from the start, holding a caption.
 */
const Page = Html.component({
  message: PageMessage,
  model: Schema.Struct({}),
  name: 'Page',
}).make({
  init: Function.constant({}),
  update: {
    RequestedCloseViewer: ($) => {
      return $.model;
    },
  },
  view: (h) => {
    return Modal(h, {
      onClose: PageMessage.RequestedCloseViewer(),
      props: {
        open: true,
      },
      view: (parts) => {
        return ViewerDialog(h, {
          parts,
          props: 'Image viewer',
          view: [h.p.attr('id', 'caption').children('A lighthouse at dusk.')],
        });
      },
    });
  },
});

describe('ViewerDialog scene', () => {
  it.effect('draws a dialog named by its props that holds its view', () => {
    return Effect.gen(function* () {
      const scene = (yield* HtmlScene.make(Page, {})).expectMount(
        InertPage({
          open: true,
        }),
      );

      scene
        .expect(
          HtmlLocator.role('dialog', {
            name: 'Image viewer',
          }),
        )
        .toExist()
        .expect(Locator.attr('id', 'caption'))
        .toHaveText('A lighthouse at dusk.');
    });
  });
});
