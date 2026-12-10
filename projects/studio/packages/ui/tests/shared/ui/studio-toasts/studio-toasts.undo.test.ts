// @vitest-environment happy-dom

import { UiSchema } from '@effect/ui';
import { ToastProvider } from '@effect/ui-kit';
import { Html } from '@effect/ui/html';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, describe, layer } from '@effect/vitest';
import { Array, Effect, Function, Schema } from 'effect';

import { StudioToasts, ToastIdSchema, Toasts } from '#src/shared/ui/studio-toasts/studio-toasts.ts';

/**
 * What the button that posts the undo toast hears: a press.
 */
const RejecterMessage = UiSchema.TaggedEnum({
  ClickedReject: {},
});

/**
 * The id of the toast the button posts.
 */
const REJECTED = ToastIdSchema.make('rejected');

/**
 * A button that posts an undo toast.
 */
const Rejecter = Html.component({
  message: RejecterMessage,
  model: Schema.Null,
  name: 'Rejecter',
}).make({
  init: Function.constNull,
  update: {
    ClickedReject: ($) => {
      return $.send(
        ToastProvider,
        Toasts.show({
          id: REJECTED,
          message: 'Rejected',
          tone: 'undo',
        }),
      );
    },
  },
  view: (h) => {
    return h.button.attr('id', 'reject').on('click', RejecterMessage.ClickedReject()).children('Reject');
  },
});

/**
 * What the page under test hears: a press of an undo toast's Undo button.
 */
const PageMessage = UiSchema.TaggedEnum({
  PressedUndo: {
    toast: Schema.String,
  },
});

/**
 * A page that holds the toasts above the button, and remembers the id of the toast of every press of an Undo button it
 * heard.
 */
const Page = Html.component({
  message: PageMessage,
  model: Schema.Array(Schema.String),
  name: 'Page',
}).make({
  init: Function.constant([]),
  update: {
    PressedUndo: ($, { toast }) => {
      return [...$.model, toast];
    },
  },
  view: (h, model) => {
    return StudioToasts(h, {
      onUndo: (id) => {
        return PageMessage.PressedUndo({
          toast: id,
        });
      },
      view: (stack) => {
        return h.main.children(Rejecter(h, {}), h.p.attr('id', 'undone').children(Array.join(model, ',')), stack);
      },
    });
  },
});

describe('Studio toasts that offer to undo', () => {
  layer(TestHost.layer())('in the test host', (it) => {
    it.effect('close the toast and send its id once, though its Undo button is pressed again while the toast leaves', () => {
      return Effect.gen(function* () {
        const root = yield* TestHost.mount(Page, {});
        Locator.fire(root.get(Locator.attr('id', 'reject')), 'click');
        yield* TestHost.settle;
        const undo = root.get(Locator.text('Undo'));
        Locator.fire(undo, 'click');
        yield* TestHost.settle;
        Locator.fire(undo, 'click');
        yield* TestHost.settle;

        assert.deepStrictEqual([Locator.textOf(root.get(Locator.attr('id', 'undone'))), root.get(Locator.attr('role', 'dialog')).attrs?.['data-ending-style']], ['rejected', '']);
      });
    });
  });
});
