import { UiSchema } from '@effect/ui';
import { BrowserHost, Html } from '@effect/ui/html';
import { assert, describe, it } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { heldAtAnyMoment, settled } from '@microeinhundert/test-kit/features/views/lib/component-views.ts';
import { documentContainer } from '@microeinhundert/test-kit/features/views/lib/document-container.ts';
import { Effect, Function, Option, pipe, Predicate, Schema, String } from 'effect';
import { userEvent } from 'vite-plus/test/browser';

import { Modal, ModalIdSchema, ModalPanel } from '#src/shared/ui/modal/modal.ts';
import { reducedMotionCss } from '#tests/helpers/reduced-motion.ts';

import styles from '#src/shared/ui/modal/modal.module.css';

/**
 * What the settings page under test hears: its modal asked to open or to close.
 */
const SettingsMessage = UiSchema.TaggedEnum({
  RequestedCloseModal: {},
  RequestedOpenModal: {},
});

/**
 * A page whose settings open in a modal (`#settings`) from their trigger, with a field and a Done button inside.
 */
const Settings = Html.component({
  message: SettingsMessage,
  model: Schema.Boolean,
  name: 'Settings',
}).make({
  init: Function.constFalse,
  update: {
    RequestedCloseModal: ($) => {
      return $.set(false);
    },
    RequestedOpenModal: ($) => {
      return $.set(true);
    },
  },
  view: (h, open) => {
    return h.main.children(
      Modal(h, {
        onClose: SettingsMessage.RequestedCloseModal(),
        onOpen: SettingsMessage.RequestedOpenModal(),
        props: {
          id: ModalIdSchema.make('settings'),
          open,
        },
        view: (dialog) => {
          return h.div.children(
            h.button.attr('id', 'elsewhere').children('Elsewhere'),
            h.p.attr('id', 'announcements').attr('aria-live', 'polite'),
            h.output.attr('id', 'progress'),
            dialog.trigger(h.button.attr('id', 'open')).children('Settings'),
            ModalPanel(h, {
              parts: dialog,
              view: [dialog.title(h.h2).children('Settings'), h.label.children('Name', h.input.attr('id', 'name')), dialog.close(h.button.attr('id', 'done')).children('Done')],
            }),
          );
        },
      }),
    );
  },
});

/**
 * Whether the dialog is on the page.
 */
const isShown = () => {
  return Predicate.isNotNull(document.querySelector('dialog'));
};

/**
 * Whether the popup is on the page with the attribute `attribute`.
 */
const popupHas = (attribute: string) => {
  return Predicate.isNotNull(document.querySelector(`.${styles.popup}[${attribute}]`));
};

/**
 * Mounts the settings page in the document for as long as the scope lives, and gives the element of an id in it.
 */
const mountSettings = Effect.gen(function* () {
  const container = yield* documentContainer;

  yield* BrowserHost.mountEffect(Settings, {}, container);
  yield* settled('the open button is drawn', () => {
    return Predicate.isNotNull(document.querySelector('#open'));
  });

  return (id: string) => {
    return Option.getOrThrow(Option.fromNullOr(document.querySelector<HTMLElement>(`#${id}`)));
  };
});

/**
 * Whether the dialog has finished opening: on the page, past its starting style.
 */
const isOpen = () => {
  return isShown() && !popupHas('data-starting-style');
};

/**
 * The id of the element with focus.
 */
const focused = () => {
  return document.activeElement?.id;
};

/**
 * Presses keys on the focused element, then waits until the element of the id `focus` has focus.
 */
const press = (keys: string, focus: string) => {
  return Effect.promise(() => {
    return userEvent.keyboard(keys);
  }).pipe(
    Effect.andThen(
      settled(`the element ${focus} has focus`, () => {
        return focused() === focus;
      }),
    ),
  );
};

describe('Modal in the browser', () => {
  it.live('opens from its trigger by keyboard, moves focus in, keeps Tab inside and makes the page inert but its stated live regions', () => {
    return Effect.gen(function* () {
      const byId = yield* mountSettings;

      byId('open').focus();
      yield* press('{Enter}', 'name');
      yield* settled('the modal is open', isOpen);
      const first = focused();
      yield* press('{Tab}', 'done');
      const second = focused();
      yield* press('{Tab}', 'name');
      const third = focused();

      assert.deepStrictEqual(
        {
          inside: [first, second, third],
          liveRegionInert: Predicate.isNotNull(byId('announcements').closest('[inert]')),
          pageHidden: Predicate.isNotNull(byId('elsewhere').closest('[aria-hidden="true"]')),
          pageInert: Predicate.isNotNull(byId('elsewhere').closest('[inert]')),
          pageStatusInert: Predicate.isNotNull(byId('progress').closest('[inert]')),
        },
        {
          inside: ['name', 'done', 'name'],
          liveRegionInert: false,
          pageHidden: true,
          pageInert: true,
          pageStatusInert: true,
        },
      );
    });
  });

  it.live('closes on Escape, gives focus back to its trigger and the page its presses', () => {
    return Effect.gen(function* () {
      const byId = yield* mountSettings;

      byId('open').focus();
      yield* press('{Enter}', 'name');
      yield* settled('the modal is open', isOpen);
      yield* press('{Escape}', 'open');
      yield* settled('the modal is closed', () => {
        return !isShown();
      });

      assert.deepStrictEqual(
        {
          focus: focused(),
          pageInert: Predicate.isNotNull(document.querySelector('[inert]')),
          shown: isShown(),
        },
        {
          focus: 'open',
          pageInert: false,
          shown: false,
        },
      );
    });
  });

  it.live('closes from its close part and gives focus back to its trigger', () => {
    return Effect.gen(function* () {
      const byId = yield* mountSettings;

      byId('open').click();
      yield* settled('the modal is open', isOpen);
      byId('done').click();
      yield* settled('the modal is closed with the open button focused', () => {
        return !isShown() && focused() === 'open';
      });

      assert.deepStrictEqual(
        {
          focus: focused(),
          shown: isShown(),
        },
        {
          focus: 'open',
          shown: false,
        },
      );
    });
  });

  it.live('gives its dialog the id it is given', () => {
    return Effect.gen(function* () {
      const byId = yield* mountSettings;

      byId('open').click();
      yield* settled('the modal is open', isOpen);

      assert.strictEqual(document.querySelector('dialog')?.id, 'settings');
    });
  });

  it.live('closes for a press outside its panel', () => {
    return Effect.gen(function* () {
      const byId = yield* mountSettings;

      byId('open').click();
      yield* settled('the modal is open', isOpen);
      const backdrop = Option.getOrThrow(Option.fromNullOr(document.querySelector<HTMLElement>(`.${styles.backdrop}`)));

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
      yield* settled('the modal is closed', () => {
        return !isShown();
      });

      assert.isFalse(isShown());
    });
  });

  it.live('stays on screen in its ending style until its close has played out', () => {
    return Effect.gen(function* () {
      const byId = yield* mountSettings;

      // The springs that the document root sets on the Site, as plain timings.
      document.documentElement.style.setProperty('--spring-smooth', '300ms linear');
      document.documentElement.style.setProperty('--spring-bouncy', '300ms linear');
      yield* Effect.addFinalizer(() => {
        return Effect.sync(() => {
          document.documentElement.removeAttribute('style');
        });
      });
      byId('open').click();
      yield* settled('the modal is open', isOpen);

      const endedStyled = yield* heldAtAnyMoment(() => {
        return popupHas('data-ending-style');
      });

      byId('done').click();
      yield* settled('the modal is closed', () => {
        return !isShown();
      });
      const closing = endedStyled();

      assert.deepStrictEqual(
        {
          closing,
          shown: isShown(),
        },
        {
          closing: true,
          shown: false,
        },
      );
    });
  });

  it.live('has no accessibility violations while open, and drops its motion under reduced motion', () => {
    return Effect.gen(function* () {
      const byId = yield* mountSettings;

      byId('open').click();
      yield* settled('the modal is open', isOpen);
      const violations = yield* accessibilityViolations(document.body);

      assert.deepStrictEqual(
        {
          reducedMotion: pipe(reducedMotionCss(), String.includes(`.${styles.popup}`)) && pipe(reducedMotionCss(), String.includes(`.${styles.backdrop}`)),
          violations,
        },
        {
          reducedMotion: true,
          violations: [],
        },
      );
    });
  });
});
