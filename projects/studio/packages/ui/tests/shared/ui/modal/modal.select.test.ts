import { UiSchema } from '@effect/ui';
import { BrowserHost, Html } from '@effect/ui/html';
import { assert, describe, it } from '@effect/vitest';
import { quiet, settled } from '@microeinhundert/test-kit/features/views/lib/component-views.ts';
import { documentContainer } from '@microeinhundert/test-kit/features/views/lib/document-container.ts';
import { Effect, Function, Option, Predicate, Schema } from 'effect';
import { userEvent } from 'vite-plus/test/browser';

import { Modal, ModalIdSchema, ModalPanel } from '#src/shared/ui/modal/modal.ts';
import { SelectControl } from '#src/shared/ui/select/select.ts';

/**
 * What the page under test hears: its modal or its select asked to open or to close.
 */
const PageMessage = UiSchema.TaggedEnum({
  OpenedSelect: {},
  RequestedCloseModal: {},
  RequestedCloseSelect: {},
  RequestedOpenModal: {},
});

/**
 * The page's state: whether the modal and the select inside it are open.
 */
const PageModel = Schema.Struct({
  isModalOpen: Schema.Boolean,
  isSelectOpen: Schema.Boolean,
});

/**
 * A page whose modal holds a select of the Studio, as the dialog of the snapshot filters does.
 */
const Page = Html.component({
  message: PageMessage,
  model: PageModel,
  name: 'ModalSelectPage',
}).make({
  init: Function.constant({
    isModalOpen: false,
    isSelectOpen: false,
  }),
  update: {
    OpenedSelect: ($) => {
      return $.evolve({
        isSelectOpen: true,
      });
    },
    RequestedCloseModal: ($) => {
      return $.evolve({
        isModalOpen: false,
      });
    },
    RequestedCloseSelect: ($) => {
      return $.evolve({
        isSelectOpen: false,
      });
    },
    RequestedOpenModal: ($) => {
      return $.evolve({
        isModalOpen: true,
      });
    },
  },
  view: (h, model) => {
    return h.main.children(
      Modal(h, {
        onClose: PageMessage.RequestedCloseModal(),
        onOpen: PageMessage.RequestedOpenModal(),
        props: {
          id: ModalIdSchema.make('filters'),
          open: model.isModalOpen,
        },
        view: (dialog) => {
          return h.div.children(
            dialog.trigger(h.button.attr('id', 'open')).children('Filters'),
            ModalPanel(h, {
              parts: dialog,
              view: [
                dialog.title(h.h2).children('Filters'),
                SelectControl(h, {
                  icon: h.span.children('i'),
                  onClose: PageMessage.RequestedCloseSelect(),
                  onOpen: PageMessage.OpenedSelect(),
                  onPick: () => {
                    return PageMessage.RequestedCloseSelect();
                  },
                  props: {
                    items: [
                      {
                        label: 'Any size',
                        value: '',
                      },
                      {
                        label: 'At least 2 MP',
                        value: '2',
                      },
                    ],
                    label: 'Original size',
                    name: 'minMegapixels',
                    open: model.isSelectOpen,
                    value: '',
                  },
                }),
              ],
            }),
          );
        },
      }),
    );
  },
});

/**
 * The select's trigger, once it is on the page.
 */
const trigger = () => {
  return document.querySelector<HTMLElement>('[role="combobox"]');
};

/**
 * Whether the select's popup is open.
 */
const isSelectOpen = () => {
  return trigger()?.getAttribute('aria-expanded') === 'true';
};

/**
 * Whether the dialog is on the page.
 */
const isShown = () => {
  return Predicate.isNotNull(document.querySelector('dialog'));
};

/**
 * Whether the dialog has left the page.
 */
const isClosed = () => {
  return !isShown();
};

/**
 * Whether the select's trigger holds the focus.
 */
const isTriggerFocused = () => {
  return Predicate.isNotNull(trigger()) && document.activeElement === trigger();
};

/**
 * Whether the dialog has finished opening, past its starting style, with the select's trigger inside it.
 */
const isModalReady = () => {
  if (Predicate.isNotNull(document.querySelector('[data-starting-style]'))) {
    return false;
  }

  return isShown() && Predicate.isNotNull(trigger());
};

/**
 * Presses a key on the focused element.
 */
const press = (keys: string) => {
  return Effect.promise(() => {
    return userEvent.keyboard(keys);
  });
};

/**
 * Moves the focus to the select's trigger and waits until it holds it, so the next key reaches the select and not
 * whatever held the focus while the page was still settling.
 */
const focusTrigger = Effect.gen(function* () {
  trigger()?.focus();
  yield* settled('the select trigger has focus', isTriggerFocused);
});

describe('Modal with a select in the browser', () => {
  it.live('closes only the popup of the select on Escape, and itself on the next Escape', () => {
    return Effect.gen(function* () {
      const container = yield* documentContainer;

      yield* BrowserHost.mountEffect(Page, {}, container);
      yield* settled('the open button is drawn', () => {
        return Predicate.isNotNull(document.querySelector('#open'));
      });
      Option.getOrThrow(Option.fromNullOr(document.querySelector<HTMLElement>('#open'))).click();
      yield* settled('the modal is ready', isModalReady);
      yield* focusTrigger;
      yield* press('{ArrowDown}');
      yield* settled('the select popup is open', isSelectOpen);
      yield* press('{Escape}');
      yield* settled('the select popup is closed', () => {
        return !isSelectOpen();
      });
      yield* quiet(isClosed);
      const afterFirst = isShown();

      yield* focusTrigger;
      yield* press('{Escape}');
      yield* settled('the modal is closed', () => {
        return !isShown();
      });

      assert.deepStrictEqual(
        {
          afterFirst,
          afterSecond: isShown(),
        },
        {
          afterFirst: true,
          afterSecond: false,
        },
      );
    });
  });
});
