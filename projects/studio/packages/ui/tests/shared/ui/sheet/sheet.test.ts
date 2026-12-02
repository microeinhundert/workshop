import { UiSchema } from '@effect/ui';
import { ToastProvider } from '@effect/ui-kit';
import { BrowserHost, Html } from '@effect/ui/html';
import { assert, describe, it } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { quiet, settled } from '@microeinhundert/test-kit/features/views/lib/component-views.ts';
import { documentContainer } from '@microeinhundert/test-kit/features/views/lib/document-container.ts';
import { Effect, Function, Number, Option, pipe, Predicate, Schema, String } from 'effect';
import { userEvent } from 'vite-plus/test/browser';

import { Sheet, SheetPanel } from '#src/shared/ui/sheet/sheet.ts';
import { StudioToasts, ToastIdSchema, Toasts } from '#src/shared/ui/studio-toasts/studio-toasts.ts';
import { reducedMotionCss } from '#tests/helpers/reduced-motion.ts';
import { studioTokens } from '#tests/helpers/studio-tokens.ts';
import { swipeDown } from '#tests/helpers/swipe.ts';

import styles from '#src/shared/ui/sheet/sheet.module.css';
import toastStyles from '#src/shared/ui/studio-toasts/studio-toasts.module.css';

/**
 * What the viewer under test hears: its sheet asked to open or to close, and its button that posts a toast.
 */
const ViewerMessage = UiSchema.TaggedEnum({
  ClickedNotify: {},
  RequestedCloseSheet: {},
  RequestedOpenSheet: {},
});

/**
 * A viewer whose details open in a sheet from their trigger, and whose other button posts a toast.
 */
const Viewer = Html.component({
  message: ViewerMessage,
  model: Schema.Boolean,
  name: 'Viewer',
}).make({
  init: Function.constFalse,
  update: {
    ClickedNotify: ($) => {
      return $.send(
        ToastProvider,
        Toasts.show({
          id: ToastIdSchema.make('saved'),
          message: 'Saved to the library',
          tone: 'failure',
        }),
      );
    },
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
          h.button.attr('id', 'notify').on('click', ViewerMessage.ClickedNotify()).children('Notify'),
          SheetPanel(h, {
            parts: drawer,
            props: {
              closeLabel: 'Close details',
              label: 'Details',
            },
            view: [h.h2.children('Details'), h.p.children('A lighthouse at dusk.')],
          }),
        );
      },
    });
  },
});

/**
 * The page around the viewer, with the Studio's toasts.
 */
const Page = Html.component({
  message: Schema.Never,
  model: Schema.Null,
  name: 'Page',
}).make({
  init: Function.constNull,
  update: ($) => {
    return $.model;
  },
  view: (h) => {
    return StudioToasts(h, {
      view: (stack) => {
        return h.main.children(Viewer(h, {}), stack);
      },
    });
  },
});

/**
 * Whether the sheet is on the page.
 */
const isShown = () => {
  return Predicate.isNotNull(document.querySelector(`.${styles.sheet}`));
};

/**
 * Whether the sheet is on the page and no close of it has started: the kit keeps a closing sheet drawn through its
 * exit, marked by its ending style, a swipe's dismissal or `inert`.
 */
const isSteadilyShown = () => {
  const sheet = document.querySelector(`.${styles.sheet}`);

  return Predicate.isNotNull(sheet) && !sheet.matches('[data-ending-style], [data-swipe-dismiss], [inert]');
};

/**
 * The element of an id in the page.
 */
const byId = (id: string) => {
  return Option.getOrThrow(Option.fromNullOr(document.querySelector<HTMLElement>(`#${id}`)));
};

/**
 * Mounts the page under the Studio's tokens for as long as the scope lives, and opens the sheet from its trigger.
 */
const openSheet = Effect.gen(function* () {
  yield* studioTokens;
  const container = yield* documentContainer;

  yield* BrowserHost.mountEffect(Page, {}, container);
  yield* settled('the details trigger is drawn', () => {
    return Predicate.isNotNull(document.querySelector('#details'));
  });

  byId('details').focus();
  byId('details').click();
  yield* settled('the sheet has started', () => {
    return Predicate.isNotNull(document.querySelector(`.${styles.sheet}:not([data-starting-style])`));
  });
});

/**
 * The open sheet.
 */
const sheetElement = () => {
  return Option.getOrThrow(Option.fromNullOr(document.querySelector<HTMLElement>(`.${styles.sheet}`)));
};

/**
 * Presses keys on the focused element, then waits until the page `shows` their outcome.
 */
const press = (keys: string, shows: () => boolean) => {
  return Effect.promise(() => {
    return userEvent.keyboard(keys);
  }).pipe(Effect.andThen(settled(`the page shows the outcome of ${keys}`, shows)));
};

/**
 * The stacking layer an element is drawn on, 0 for `auto`.
 */
const layer = (element: HTMLElement) => {
  return Number.parse(getComputedStyle(element).zIndex).pipe(Option.getOrElse(Function.constant(0)));
};

describe('Sheet in the browser', () => {
  it.live('opens in place from its trigger, named, leaving focus on it and the page usable, with no violations', () => {
    return Effect.gen(function* () {
      yield* openSheet;
      const sheet = sheetElement();
      const dialog = Option.getOrThrow(Option.fromNullOr(sheet.closest('dialog')));
      const violations = yield* accessibilityViolations(document.body);

      assert.deepStrictEqual(
        {
          focus: document.activeElement?.id,
          label: dialog.getAttribute('aria-label'),
          pageHidden: Predicate.isNotNull(byId('notify').closest('[aria-hidden="true"], [inert]')),
          topLayer: dialog.matches(':modal, :popover-open'),
          violations,
        },
        {
          focus: 'details',
          label: 'Details',
          pageHidden: false,
          topLayer: false,
          violations: [],
        },
      );
    });
  });

  it.live('closes on Escape and gives focus inside back to its trigger', () => {
    return Effect.gen(function* () {
      yield* openSheet;

      sheetElement().querySelector('button')?.focus();
      yield* press('{Escape}', () => {
        return !isShown() && document.activeElement === byId('details');
      });

      assert.deepStrictEqual(
        {
          focus: document.activeElement?.id,
          shown: isShown(),
        },
        {
          focus: byId('details').id,
          shown: false,
        },
      );
    });
  });

  it.live('closes for a swipe down past half its height, and stays for a short one', () => {
    return Effect.gen(function* () {
      yield* openSheet;
      const sheet = sheetElement();

      yield* swipeDown(sheet, 30);
      yield* quiet(() => {
        return !isSteadilyShown();
      });
      const afterShort = isSteadilyShown();
      yield* swipeDown(sheet, sheet.getBoundingClientRect().height * 0.8);
      yield* settled('the sheet is closed', () => {
        return !isShown();
      });

      assert.deepStrictEqual(
        {
          afterLong: isShown(),
          afterShort,
        },
        {
          afterLong: false,
          afterShort: true,
        },
      );
    });
  });

  it.live('shows a toast posted while it is open above it, reachable and announced', () => {
    return Effect.gen(function* () {
      yield* openSheet;

      byId('notify').click();
      yield* settled('the toast is drawn', () => {
        return Predicate.isNotNull(document.querySelector(`.${toastStyles.toast}`));
      });
      const toast = Option.getOrThrow(Option.fromNullOr(document.querySelector<HTMLElement>(`.${toastStyles.toast}`)));
      const box = toast.getBoundingClientRect();
      const stack = Option.getOrThrow(Option.fromNullOr(toast.closest<HTMLElement>(`.${toastStyles.stack}`)));

      assert.deepStrictEqual(
        {
          hidden: Predicate.isNotNull(toast.closest('[aria-hidden="true"], [inert]')),
          onTop: toast.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)),
          stacksAbove: Number.isGreaterThan(layer(stack), layer(sheetElement())),
        },
        {
          hidden: false,
          onTop: true,
          stacksAbove: true,
        },
      );
    });
  });

  it.live('drops its motion under reduced motion', () => {
    return Effect.sync(() => {
      assert.isTrue(pipe(reducedMotionCss(), String.includes(`.${styles.sheet}`)));
    });
  });
});
