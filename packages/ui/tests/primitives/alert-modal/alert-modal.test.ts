import { UiSchema } from '@effect/ui';
import { BrowserHost, Html } from '@effect/ui/html';
import { assert, describe, it } from '@effect/vitest';
import { TrashIcon } from '@studio/icons/views/trash.ts';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { quiet, settled } from '@studio/test-kit/component-views.ts';
import { Effect, Option, Schema } from 'effect';
import { userEvent } from 'vite-plus/test/browser';

import { AlertModal } from '#src/primitives/alert-modal/alert-modal.ts';
import { ModalIdSchema } from '#src/primitives/modal/modal.ts';

import modalStyles from '#src/primitives/modal/modal.module.css';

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
 * A library whose delete button asks first, in an alert, and whose deletion fails.
 */
const Library = Html.component({
  message: LibraryMessage,
  model: LibraryModel,
  name: 'Library',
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
        open: () => {
          return true;
        },
      });
    },
    ConfirmedDeleteAlert: ($) => {
      return $.evolve({
        isDeleting: () => {
          return true;
        },
      });
    },
    KeptDeleteAlert: ($) => {
      return $.evolve({
        open: () => {
          return false;
        },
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
          confirmLabel: 'Delete image',
          description: 'The image goes for good.',
          eyebrow: 'MANAGE GENERATION',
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
  return document.querySelector('dialog') !== null;
};

/**
 * Mounts the library in the document for as long as the scope lives, opens its alert from the delete button, and
 * gives the alert.
 */
const openAlert = Effect.gen(function* () {
  const container = yield* Effect.acquireRelease(
    Effect.sync(() => {
      const element = document.createElement('div');

      document.body.append(element);

      return element;
    }),
    (element) => {
      return Effect.sync(() => {
        element.remove();
      });
    },
  );

  yield* BrowserHost.mountEffect(Library, {}, container);
  yield* settled(() => {
    return document.querySelector('#delete') !== null;
  });
  const button = Option.getOrThrow(Option.fromNullOr(document.querySelector<HTMLElement>('#delete')));

  button.focus();
  button.click();
  yield* settled(() => {
    return focused() === 'Keep image' && document.querySelector(`.${modalStyles.popup}:not([data-starting-style])`) !== null;
  });

  return Option.getOrThrow(Option.fromNullOr(document.querySelector('dialog')));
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
    }).pipe(Effect.scoped);
  });

  it.live('keeps the image on Escape and gives focus back to the delete button', () => {
    return Effect.gen(function* () {
      yield* openAlert;
      yield* Effect.promise(() => {
        return userEvent.keyboard('{Escape}');
      });
      yield* settled(() => {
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
    }).pipe(Effect.scoped);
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
    }).pipe(Effect.scoped);
  });

  it.live('disables both choices while the confirmed deletion runs, and announces its failure', () => {
    return Effect.gen(function* () {
      const alert = yield* openAlert;

      yield* Effect.promise(() => {
        return userEvent.keyboard('{Tab}{Enter}');
      });
      yield* settled(() => {
        return alert.querySelector('[role="alert"]')?.textContent !== '';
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
    }).pipe(Effect.scoped);
  });
});
