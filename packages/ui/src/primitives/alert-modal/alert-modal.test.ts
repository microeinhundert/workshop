import { UiSchema } from '@effect/ui';
import { BrowserHost, Html } from '@effect/ui/html';
import { assert, describe, it } from '@effect/vitest';
import { TrashIcon } from '@studio/icons/views/trash.ts';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { Duration, Effect, Option, Schema } from 'effect';
import { userEvent } from 'vite-plus/test/browser';

import { AlertModal } from '#src/primitives/alert-modal/alert-modal.ts';

import modalStyles from '#src/primitives/modal/modal.module.css';

/**
 * What the library under test hears: its delete button, and the keep and confirm choices of its alert.
 */
const LibraryMessage = UiSchema.TaggedEnum({
  ClickedDelete: {},
  Confirmed: {},
  Kept: {},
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
    Confirmed: ($) => {
      return $.evolve({
        isDeleting: () => {
          return true;
        },
      });
    },
    Kept: ($) => {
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
        onConfirm: LibraryMessage.Confirmed(),
        onKeep: LibraryMessage.Kept(),
        props: {
          confirmLabel: 'Delete image',
          description: 'The image goes for good.',
          eyebrow: 'MANAGE GENERATION',
          failure: isDeleting ? Option.some('The image could not be deleted.') : Option.none(),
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
 * Lets a render and the dialog's focus moves settle.
 */
const SETTLE = Effect.sleep(Duration.millis(150));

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
  yield* SETTLE;
  const button = Option.getOrThrow(Option.fromNullOr(document.querySelector<HTMLElement>('#delete')));

  button.focus();
  button.click();
  yield* SETTLE;

  return Option.getOrThrow(Option.fromNullOr(document.querySelector('dialog')));
});

/**
 * The text of the element with focus.
 */
const focused = () => {
  return document.activeElement?.textContent;
};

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
  it.live('opens as an alert named by its title and copy, with focus on the keep choice and no violations', () => {
    return Effect.gen(function* () {
      const alert = yield* openAlert;
      const violations = yield* accessibilityViolations(document.body);

      assert.deepStrictEqual(
        {
          description: pointedText(alert, 'aria-describedby'),
          focus: focused(),
          role: alert.getAttribute('role'),
          title: pointedText(alert, 'aria-labelledby'),
          violations,
        },
        {
          description: 'The image goes for good.',
          focus: 'Keep image',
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
      yield* SETTLE;

      assert.deepStrictEqual(
        {
          focus: focused(),
          shown: document.querySelector('dialog') !== null,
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
      yield* SETTLE;

      assert.isNotNull(document.querySelector('dialog'));
    }).pipe(Effect.scoped);
  });

  it.live('disables both choices while the confirmed deletion runs, and announces its failure', () => {
    return Effect.gen(function* () {
      const alert = yield* openAlert;

      yield* Effect.promise(() => {
        return userEvent.keyboard('{Tab}{Enter}');
      });
      yield* SETTLE;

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
