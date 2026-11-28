import { UiSchema } from '@effect/ui';
import { ToastProvider } from '@effect/ui-kit';
import { BrowserHost, Html } from '@effect/ui/html';
import { assert, describe, it } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { quiet, settled } from '@studio/test-kit/component-views.ts';
import { Effect, Number, Option, Schema, String } from 'effect';
import { userEvent } from 'vite-plus/test/browser';

import { Sheet, SheetPanel } from '#src/primitives/sheet/sheet.ts';
import { StudioToasts, ToastIdSchema, Toasts } from '#src/primitives/toasts/toasts.ts';
import { reducedMotionCss } from '#tests/helpers/reduced-motion.ts';
import { swipeDown } from '#tests/helpers/swipe.ts';

import styles from '#src/primitives/sheet/sheet.module.css';
import toastStyles from '#src/primitives/toasts/toasts.module.css';
import tokens from '#src/styles/tokens.module.css';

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
  init: () => {
    return false;
  },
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
          SheetPanel(h, drawer, {
            closeLabel: 'Close details',
            content: [h.h2.children('Details'), h.p.children('A lighthouse at dusk.')],
            label: 'Details',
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
  init: () => {
    return null;
  },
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
  return document.querySelector(`.${styles.sheet}`) !== null;
};

/**
 * Whether the sheet is on the page and no close of it has started: the kit keeps a closing sheet drawn through its
 * exit, marked by its ending style, a swipe's dismissal or `inert`.
 */
const isSteadilyShown = () => {
  const sheet = document.querySelector(`.${styles.sheet}`);

  return sheet !== null && !sheet.matches('[data-ending-style], [data-swipe-dismiss], [inert]');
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
  const container = yield* Effect.acquireRelease(
    Effect.sync(() => {
      const element = document.createElement('div');

      document.documentElement.classList.add(tokens.tokens);
      document.body.append(element);

      return element;
    }),
    (element) => {
      return Effect.sync(() => {
        element.remove();
        document.documentElement.classList.remove(tokens.tokens);
      });
    },
  );

  yield* BrowserHost.mountEffect(Page, {}, container);
  yield* settled(() => {
    return document.querySelector('#details') !== null;
  });

  byId('details').focus();
  byId('details').click();
  yield* settled(() => {
    return document.querySelector(`.${styles.sheet}:not([data-starting-style])`) !== null;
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
  }).pipe(Effect.andThen(settled(shows)));
};

/**
 * The stacking layer an element is drawn on, 0 for `auto`.
 */
const layer = (element: HTMLElement) => {
  return Number.parse(getComputedStyle(element).zIndex).pipe(
    Option.getOrElse(() => {
      return 0;
    }),
  );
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
          pageHidden: byId('notify').closest('[aria-hidden="true"], [inert]') !== null,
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
    }).pipe(Effect.scoped);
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
    }).pipe(Effect.scoped);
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
      yield* settled(() => {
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
    }).pipe(Effect.scoped);
  });

  it.live('shows a toast posted while it is open above it, reachable and announced', () => {
    return Effect.gen(function* () {
      yield* openSheet;

      byId('notify').click();
      yield* settled(() => {
        return document.querySelector(`.${toastStyles.toast}`) !== null;
      });
      const toast = Option.getOrThrow(Option.fromNullOr(document.querySelector<HTMLElement>(`.${toastStyles.toast}`)));
      const box = toast.getBoundingClientRect();
      const stack = Option.getOrThrow(Option.fromNullOr(toast.closest<HTMLElement>(`.${toastStyles.stack}`)));

      assert.deepStrictEqual(
        {
          hidden: toast.closest('[aria-hidden="true"], [inert]') !== null,
          onTop: toast.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)),
          stacksAbove: Number.isGreaterThan(layer(stack), layer(sheetElement())),
        },
        {
          hidden: false,
          onTop: true,
          stacksAbove: true,
        },
      );
    }).pipe(Effect.scoped);
  });

  it.live('drops its motion under reduced motion', () => {
    return Effect.sync(() => {
      assert.isTrue(String.includes(`.${styles.sheet}`)(reducedMotionCss()));
    });
  });
});
