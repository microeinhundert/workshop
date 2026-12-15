import { UiSchema } from '@effect/ui';
import { BrowserHost, Html } from '@effect/ui/html';
import { assert, describe, it } from '@effect/vitest';
import { TrashIcon } from '@microeinhundert/studio-icons';
import { accessibilityViolations, documentContainer, quiet, settled } from '@microeinhundert/test-kit/views';
import { Effect, Function, Option, Predicate, Schema, String } from 'effect';
import { userEvent } from 'vite-plus/test/browser';

import { AlertModal } from '#src/shared/ui/alert-modal/alert-modal.ts';
import { ModalIdSchema } from '#src/shared/ui/modal/modal.ts';

import modalStyles from '#src/shared/ui/modal/modal.module.css';

/**
 * What the library under test hears: its delete button, and the keep and confirm choices of its alert.
 */
const LibraryMessage = UiSchema.TaggedEnum({
  ClickedDelete: {},
  ConfirmedDeleteAlert: {},
  KeptDeleteAlert: {},
});

/**
 * Whether the library's alert is open, and whether its deletion runs, which then fails.
 */
const LibraryModel = Schema.Struct({
  isDeleting: Schema.Boolean,
  open: Schema.Boolean,
});

/**
 * Whether something else blocks the library's deletion, which keeps the alert from confirming it.
 */
const LibraryProps = Schema.Struct({
  isBlocked: Schema.Boolean,
});

/**
 * A library whose delete button asks first, in an alert, and whose deletion fails.
 */
const Library = Html.component({
  message: LibraryMessage,
  model: LibraryModel,
  name: 'Library',
  props: LibraryProps,
}).make({
  init: () => {
    return LibraryModel.make({
      isDeleting: false,
      open: false,
    });
  },
  update: {
    ClickedDelete: ($) => {
      return $.evolve({
        open: Function.constTrue,
      });
    },
    ConfirmedDeleteAlert: ($) => {
      return $.evolve({
        isDeleting: Function.constTrue,
      });
    },
    KeptDeleteAlert: ($) => {
      return $.evolve({
        open: Function.constFalse,
      });
    },
  },
  view: (h, { isDeleting, open }) => {
    return h.main.children(
      h.button.attr('id', 'delete').on('click', LibraryMessage.ClickedDelete()).children('Delete'),
      AlertModal(h, {
        icon: TrashIcon(h),
        onConfirm: LibraryMessage.ConfirmedDeleteAlert(),
        onKeep: LibraryMessage.KeptDeleteAlert(),
        props: {
          choiceIds: {
            confirm: 'confirm',
            keep: 'cancel',
          },
          confirmDisabled: h.props.isBlocked,
          confirmLabel: 'Delete image',
          description: 'The image goes for good.',
          failure: isDeleting ? Option.some('The image could not be deleted.') : Option.none(),
          id: ModalIdSchema.make('delete-dialog'),
          isBusy: isDeleting,
          keepLabel: 'Keep image',
          open,
          title: 'Delete this image?',
        },
      }),
    );
  },
});

/**
 * The text of the element with focus.
 */
const focused = () => {
  return document.activeElement?.textContent;
};

/**
 * Whether the alert is on the page.
 */
const isShown = () => {
  return Predicate.isNotNull(document.querySelector('dialog'));
};

/**
 * Mounts the library in the document for as long as the scope lives, opens its alert from the delete button, and
 * gives the alert.
 */
const openAlertWith = Effect.fnUntraced(function* (props: typeof LibraryProps.Type) {
  const container = yield* documentContainer;

  yield* BrowserHost.mountEffect(Library, props, container);
  yield* settled('the delete button is drawn', () => {
    return Predicate.isNotNull(document.querySelector('#delete'));
  });
  const button = Option.getOrThrow(Option.fromNullOr(document.querySelector<HTMLElement>('#delete')));

  button.focus();
  button.click();
  yield* settled('the alert modal is open with Keep image focused', () => {
    return focused() === 'Keep image' && Predicate.isNotNull(document.querySelector(`.${modalStyles.popup}:not([data-starting-style])`));
  });

  return Option.getOrThrow(Option.fromNullOr(document.querySelector('dialog')));
});

/**
 * Opens the alert of a library that blocks nothing.
 */
const openAlert = openAlertWith({
  isBlocked: false,
});

/**
 * The text of the element an `aria-labelledby` or `aria-describedby` of the alert points at.
 */
const pointedText = (alert: Element, attribute: string) => {
  return Option.fromNullOr(alert.getAttribute(attribute)).pipe(
    Option.flatMapNullishOr((id) => {
      return document.querySelector(`#${CSS.escape(id)}`)?.textContent;
    }),
    Option.getOrUndefined,
  );
};

describe('AlertModal in the browser', () => {
  it.live('opens as an alert with the ids its owner gave, named by its title and copy, with focus on the keep choice and no violations', () => {
    return Effect.gen(function* () {
      const alert = yield* openAlert;
      const violations = yield* accessibilityViolations(document.body);

      assert.deepStrictEqual(
        {
          choiceIds: Array.from(alert.querySelectorAll('button'), (button) => {
            return button.id;
          }),
          description: pointedText(alert, 'aria-describedby'),
          focus: focused(),
          id: alert.id,
          role: alert.getAttribute('role'),
          title: pointedText(alert, 'aria-labelledby'),
          violations,
        },
        {
          choiceIds: ['cancel', 'confirm'],
          description: 'The image goes for good.',
          focus: 'Keep image',
          id: 'delete-dialog',
          role: 'alertdialog',
          title: 'Delete this image?',
          violations: [],
        },
      );
    });
  });

  it.live('keeps the image on Escape and gives focus back to the delete button', () => {
    return Effect.gen(function* () {
      yield* openAlert;
      yield* Effect.promise(() => {
        return userEvent.keyboard('{Escape}');
      });
      yield* settled('the alert modal is closed with Delete focused', () => {
        return !isShown() && focused() === 'Delete';
      });

      assert.deepStrictEqual(
        {
          focus: focused(),
          shown: isShown(),
        },
        {
          focus: 'Delete',
          shown: false,
        },
      );
    });
  });

  it.live('stays open for a press outside its panel', () => {
    return Effect.gen(function* () {
      yield* openAlert;
      const backdrop = Option.getOrThrow(Option.fromNullOr(document.querySelector<HTMLElement>(`.${modalStyles.backdrop}`)));

      yield* Effect.promise(() => {
        // The kit's layer over the viewport takes the press first, as it does for a person's.
        return userEvent.click(backdrop, {
          force: true,
          position: {
            x: 5,
            y: 5,
          },
        });
      });
      yield* quiet(() => {
        return !isShown();
      });

      assert.isTrue(isShown());
    });
  });

  it.live('disables both choices while the confirmed deletion runs, and announces its failure', () => {
    return Effect.gen(function* () {
      const alert = yield* openAlert;

      yield* Effect.promise(() => {
        return userEvent.keyboard('{Tab}{Enter}');
      });
      yield* settled('the alert shows its message', () => {
        return Option.exists(Option.fromNullishOr(alert.querySelector('[role="alert"]')?.textContent), String.isNonEmpty);
      });

      assert.deepStrictEqual(
        {
          disabled: Array.from(alert.querySelectorAll('button'), (button) => {
            return button.disabled;
          }),
          failure: alert.querySelector('[role="alert"]')?.textContent,
        },
        {
          disabled: [true, true],
          failure: 'The image could not be deleted.',
        },
      );
    });
  });

  it.live('disables only the confirm choice while the deletion is blocked', () => {
    return Effect.gen(function* () {
      const alert = yield* openAlertWith({
        isBlocked: true,
      });

      assert.deepStrictEqual(
        Array.from(alert.querySelectorAll('button'), (button) => {
          return button.disabled;
        }),
        [false, true],
      );
    });
  });
});
