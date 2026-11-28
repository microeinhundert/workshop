// @vitest-environment happy-dom
import { UiSchema } from '@effect/ui';
import { Dialog } from '@effect/ui-kit';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { layer } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { Sheet, SheetPanel } from '#src/primitives/sheet/sheet.ts';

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
  init: () => {
    return true;
  },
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
          SheetPanel(h, drawer, {
            closeLabel: 'Close details',
            content: [h.p.attr('id', 'caption').children('A lighthouse at dusk.')],
            label: 'Details',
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

/**
 * The Model of the kit's dialog under the sheet once its first open frame has rendered, so it no longer holds the
 * sheet at its starting style.
 */
const STARTED = {
  closeMethod: null,
  mounted: true,
  nestedOpen: 0,
  openMethod: 'mouse',
  reason: null,
  started: true,
  trigger: null,
};

layer(TestHost.layer())('Sheet scene', (it) => {
  it.effect('draws an opening sheet named, with its close button, and keeps its content back while it starts', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Viewer, {});

      scene.expect(SHEET).toExist().expect(STARTING).toExist().expect(CLOSE).toExist().expect(CAPTION).toBeAbsent();
    });
  });

  it.effect('draws its content once the sheet has left its starting style', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Viewer, {});

      scene.givenChild(Dialog, STARTED).expect(SHEET).toExist().expect(STARTING).toBeAbsent().expect(CAPTION).toHaveText('A lighthouse at dusk.');
    });
  });
});
