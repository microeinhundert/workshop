// @vitest-environment happy-dom

import { UiSchema } from '@effect/ui';
import { Dialog } from '@effect/ui-kit';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { startedDialog } from '@microeinhundert/test-kit/features/views/lib/kit-dialogs.ts';
import { Effect, Function, Schema } from 'effect';

import { Sheet, SheetPanel } from '#src/shared/ui/sheet/sheet.ts';

/**
 * What the viewer under test hears: its sheet asked to open or to close.
 */
const ViewerMessage = UiSchema.TaggedEnum({
  RequestedCloseSheet: {},
  RequestedOpenSheet: {},
});

/**
 * A viewer whose details sheet is open from the start.
 */
const Viewer = Html.component({
  message: ViewerMessage,
  model: Schema.Boolean,
  name: 'Viewer',
}).make({
  init: Function.constTrue,
  update: {
    RequestedCloseSheet: ($) => {
      return $.set(false);
    },
    RequestedOpenSheet: ($) => {
      return $.set(true);
    },
  },
  view: (h, open) => {
    return Sheet(h, {
      onClose: ViewerMessage.RequestedCloseSheet(),
      onOpen: ViewerMessage.RequestedOpenSheet(),
      props: {
        open,
      },
      view: (drawer) => {
        return h.div.children(
          drawer.trigger(h.button.attr('id', 'details')).children('Details'),
          SheetPanel(h, {
            parts: drawer,
            props: {
              closeLabel: 'Close details',
              label: 'Details',
            },
            view: [h.p.attr('id', 'caption').children('A lighthouse at dusk.')],
          }),
        );
      },
    });
  },
});

/**
 * The sheet, found by its name.
 */
const SHEET = HtmlLocator.role('dialog', {
  name: 'Details',
});

/**
 * The close button of the sheet.
 */
const CLOSE = HtmlLocator.role('button', {
  name: 'Close details',
});

/**
 * The content the viewer passes the sheet.
 */
const CAPTION = Locator.attr('id', 'caption');

/**
 * The part the kit holds at its starting style: the sheet itself, as it opens.
 */
const STARTING = Locator.attr('data-starting-style', '');

describe('Sheet scene', () => {
  it.effect('draws an opening sheet named, with its close button, and keeps its content back while it starts', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Viewer, {});

      scene.expect(SHEET).toExist().expect(STARTING).toExist().expect(CLOSE).toExist().expect(CAPTION).toBeAbsent();
    });
  });

  it.effect('draws its content once the sheet has left its starting style', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Viewer, {});
      const started = yield* startedDialog;

      scene.givenChild(Dialog, started).expect(SHEET).toExist().expect(STARTING).toBeAbsent().expect(CAPTION).toHaveText('A lighthouse at dusk.');
    });
  });
});
