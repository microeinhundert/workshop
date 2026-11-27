import { UiSchema } from '@effect/ui';
import { BrowserHost, Html } from '@effect/ui/html';
import { assert, describe, it } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { Duration, Effect, Option, Schema, String } from 'effect';
import { userEvent } from 'vite-plus/test/browser';

import { Modal, ModalPanel } from '#src/primitives/modal/modal.ts';
import { reducedMotionCss } from '#tests/helpers/reduced-motion.ts';

import styles from '#src/primitives/modal/modal.module.css';

/**
 * What the settings page under test hears: its modal asked to open or to close.
 */
const SettingsMessage = UiSchema.TaggedEnum({
  Closed: {},
  Opened: {},
});

/**
 * A page whose settings open in a modal from their trigger, with a field and a Done button inside.
 */
const Settings = Html.component({
  message: SettingsMessage,
  model: Schema.Boolean,
  name: 'Settings',
}).make({
  init: () => {
    return false;
  },
  update: {
    Closed: ($) => {
      return $.set(false);
    },
    Opened: ($) => {
      return $.set(true);
    },
  },
  view: (h, open) => {
    return h.main.children(
      Modal(h, {
        onClose: SettingsMessage.Closed(),
        onOpen: SettingsMessage.Opened(),
        props: {
          open,
        },
        view: (modal) => {
          return h.div.children(
            h.button.attr('id', 'elsewhere').children('Elsewhere'),
            modal.trigger(h.button.attr('id', 'open')).children('Settings'),
            ModalPanel(h, modal, [modal.title(h.h2).children('Settings'), h.label.children('Name', h.input.attr('id', 'name')), modal.close(h.button.attr('id', 'done')).children('Done')]),
          );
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
 * Mounts the settings page in the document for as long as the scope lives, and gives the element of an id in it.
 */
const mountSettings = Effect.gen(function* () {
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

  yield* BrowserHost.mountEffect(Settings, {}, container);
  yield* SETTLE;

  return (id: string) => {
    return Option.getOrThrow(Option.fromNullOr(document.querySelector<HTMLElement>(`#${id}`)));
  };
});

/**
 * Presses keys on the focused element and lets the page settle.
 */
const press = (keys: string) => {
  return Effect.promise(() => {
    return userEvent.keyboard(keys);
  }).pipe(Effect.andThen(SETTLE));
};

/**
 * The id of the element with focus.
 */
const focused = () => {
  return document.activeElement?.id;
};

describe('Modal in the browser', () => {
  it.live('opens from its trigger by keyboard, moves focus in, keeps Tab inside and hides the page', () => {
    return Effect.gen(function* () {
      const byId = yield* mountSettings;

      byId('open').focus();
      yield* press('{Enter}');
      const first = focused();
      yield* press('{Tab}');
      const second = focused();
      yield* press('{Tab}');
      const third = focused();

      assert.deepStrictEqual(
        {
          inside: [first, second, third],
          pageHidden: byId('elsewhere').closest('[aria-hidden="true"]') !== null,
        },
        {
          inside: ['name', 'done', 'name'],
          pageHidden: true,
        },
      );
    }).pipe(Effect.scoped);
  });

  it.live('closes on Escape and gives focus back to its trigger', () => {
    return Effect.gen(function* () {
      const byId = yield* mountSettings;

      byId('open').focus();
      yield* press('{Enter}');
      yield* press('{Escape}');

      assert.deepStrictEqual(
        {
          focus: focused(),
          shown: document.querySelector('dialog') !== null,
        },
        {
          focus: 'open',
          shown: false,
        },
      );
    }).pipe(Effect.scoped);
  });

  it.live('closes from its close part and gives focus back to its trigger', () => {
    return Effect.gen(function* () {
      const byId = yield* mountSettings;

      byId('open').click();
      yield* SETTLE;
      byId('done').click();
      yield* SETTLE;

      assert.deepStrictEqual(
        {
          focus: focused(),
          shown: document.querySelector('dialog') !== null,
        },
        {
          focus: 'open',
          shown: false,
        },
      );
    }).pipe(Effect.scoped);
  });

  it.live('closes for a press outside its panel', () => {
    return Effect.gen(function* () {
      const byId = yield* mountSettings;

      byId('open').click();
      yield* SETTLE;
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
      yield* SETTLE;

      assert.isNull(document.querySelector('dialog'));
    }).pipe(Effect.scoped);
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
      yield* Effect.sleep(Duration.millis(500));
      byId('done').click();
      yield* Effect.sleep(Duration.millis(50));
      const closing = document.querySelector<HTMLElement>(`.${styles.popup}`)?.dataset.endingStyle !== undefined;
      yield* Effect.sleep(Duration.millis(600));

      assert.deepStrictEqual(
        {
          closing,
          shown: document.querySelector('dialog') !== null,
        },
        {
          closing: true,
          shown: false,
        },
      );
    }).pipe(Effect.scoped);
  });

  it.live('has no accessibility violations while open, and drops its motion under reduced motion', () => {
    return Effect.gen(function* () {
      const byId = yield* mountSettings;

      byId('open').click();
      yield* SETTLE;
      const violations = yield* accessibilityViolations(document.body);

      assert.deepStrictEqual(
        {
          reducedMotion: String.includes(`.${styles.popup}`)(reducedMotionCss()) && String.includes(`.${styles.backdrop}`)(reducedMotionCss()),
          violations,
        },
        {
          reducedMotion: true,
          violations: [],
        },
      );
    }).pipe(Effect.scoped);
  });
});
