// @vitest-environment happy-dom

import { UiSchema } from '@effect/ui';
import { ToastProvider } from '@effect/ui-kit';
import { BrowserHost, Html } from '@effect/ui/html';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, describe, it as inDocument, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { settled } from '@microeinhundert/test-kit/features/views/lib/component-views.ts';
import { documentContainer } from '@microeinhundert/test-kit/features/views/lib/document-container.ts';
import { Duration, Effect, Function, pipe, Predicate, Schema, String } from 'effect';
import { TestClock } from 'effect/testing';

import { StudioToasts, ToastIdSchema, Toasts } from '#src/shared/ui/studio-toasts/studio-toasts.ts';
import { reducedMotionCss } from '#tests/helpers/reduced-motion.ts';

import styles from '#src/shared/ui/studio-toasts/studio-toasts.module.css';

/**
 * What the page under test hears: a press of its upload button, of the button that posts a failure, or of the button
 * that withdraws the upload's toast.
 */
const PageMessage = UiSchema.TaggedEnum({
  ClickedFail: {},
  ClickedFinish: {},
  ClickedSucceed: {},
  ClickedUpload: {},
});

/**
 * The id of the toast the page shows while it uploads.
 */
const UPLOAD = ToastIdSchema.make('upload');

/**
 * A page that posts a progress toast as it uploads, closes it once the upload finishes, and posts a numbered failure
 * for each press of "Fail".
 */
const Uploader = Html.component({
  message: PageMessage,
  model: Schema.Finite,
  name: 'Uploader',
}).make({
  init: Function.constant(0),
  update: {
    ClickedFail: ($) => {
      return $.set($.model + 1).send(
        ToastProvider,
        Toasts.show({
          id: ToastIdSchema.make(`failure-${$.model + 1}`),
          message: `Failure ${$.model + 1}`,
          tone: 'failure',
        }),
      );
    },
    ClickedFinish: ($) => {
      return $.send(ToastProvider, Toasts.close(UPLOAD));
    },
    ClickedSucceed: ($) => {
      return $.send(
        ToastProvider,
        Toasts.show({
          id: ToastIdSchema.make('success'),
          message: 'Copied',
          tone: 'success',
        }),
      );
    },
    ClickedUpload: ($) => {
      return $.send(
        ToastProvider,
        Toasts.show({
          id: UPLOAD,
          message: 'Uploading',
          tone: 'progress',
        }),
      );
    },
  },
  view: (h) => {
    return h.div.children(
      h.button.attr('id', 'upload').on('click', PageMessage.ClickedUpload()).children('Upload'),
      h.button.attr('id', 'finish').on('click', PageMessage.ClickedFinish()).children('Finish'),
      h.button.attr('id', 'succeed').on('click', PageMessage.ClickedSucceed()).children('Succeed'),
      h.button.attr('id', 'fail').on('click', PageMessage.ClickedFail()).children('Fail'),
    );
  },
});

/**
 * The page under test, holding the uploader above the stack of toasts.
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
        return h.main.children(Uploader(h, {}), stack);
      },
    });
  },
});

/**
 * The page mounted on the test host, with a way to press its buttons and to read its toasts.
 */
const mountedPage = Effect.gen(function* () {
  const root = yield* TestHost.mount(Page, {});

  /**
   * Presses the page's button `id`, and lets the page settle.
   */
  const press = Effect.fnUntraced(function* (id: string) {
    Locator.fire(root.get(Locator.attr('id', id)), 'click');
    yield* TestHost.settle;
  });

  return {
    dismiss: Effect.fnUntraced(function* () {
      Locator.fire(root.get(Locator.attr('aria-label', 'Dismiss')), 'click');
      yield* TestHost.settle;
    }),
    press,
    region: () => {
      return root.get(Locator.attr('role', 'region'));
    },
    toasts: () => {
      return root.all(Locator.attr('role', 'dialog'));
    },
  };
});

describe('Studio toasts', () => {
  layer(TestHost.layer())('in the test host', (it) => {
    it.effect('names the stack "Notifications" and announces each toast once, politely, as it arrives', () => {
      return Effect.gen(function* () {
        const page = yield* mountedPage;

        yield* page.press('fail');

        const [toast] = page.toasts();

        assert.strictEqual(page.region().attrs?.['aria-label'], 'Notifications');
        assert.strictEqual(page.region().attrs?.['aria-live'], 'polite');
        assert.isUndefined(toast?.attrs?.['aria-live']);
        assert.strictEqual(toast?.attrs?.['data-type'], 'failure');
        assert.include(Locator.textOf(page.region()), 'Failure 1');
      });
    });

    it.effect('keeps a toast until the page closes it', () => {
      return Effect.gen(function* () {
        const page = yield* mountedPage;

        yield* page.press('upload');
        yield* TestClock.adjust(Duration.minutes(1));
        yield* TestHost.settle;

        assert.lengthOf(page.toasts(), 1);
        assert.strictEqual(page.toasts()[0]?.attrs?.['data-type'], 'progress');

        yield* page.press('finish');

        assert.strictEqual(page.toasts()[0]?.attrs?.['data-ending-style'], '');
      });
    });

    it.effect('closes a toast that tells a success by itself after a few seconds', () => {
      return Effect.gen(function* () {
        const page = yield* mountedPage;

        yield* page.press('succeed');

        assert.strictEqual(page.toasts()[0]?.attrs?.['data-type'], 'success');
        assert.isUndefined(page.toasts()[0]?.attrs?.['data-ending-style']);

        yield* TestClock.adjust(Duration.seconds(5));
        yield* TestHost.settle;

        assert.strictEqual(page.toasts()[0]?.attrs?.['data-ending-style'], '');
      });
    });

    it.effect('closes a toast the person dismisses', () => {
      return Effect.gen(function* () {
        const page = yield* mountedPage;

        yield* page.press('fail');
        yield* page.dismiss();

        assert.strictEqual(page.toasts()[0]?.attrs?.['data-ending-style'], '');
      });
    });

    it.effect('shows the newest three toasts and keeps older ones waiting behind them', () => {
      return Effect.gen(function* () {
        const page = yield* mountedPage;

        yield* page.press('fail');
        yield* page.press('fail');
        yield* page.press('fail');
        yield* page.press('fail');

        assert.include(Locator.textOf(page.region()), 'Failure 4');
        assert.strictEqual(Locator.textOf(page.toasts()[3] ?? page.region()), 'Failure 1');
        assert.strictEqual(page.toasts()[3]?.attrs?.['data-limited'], '');
        assert.strictEqual(page.toasts()[3]?.attrs?.inert, '');
      });
    });
  });

  describe('in the document', () => {
    inDocument.live('passes every accessibility check with a toast on the page, and holds still under reduced motion', () => {
      return Effect.gen(function* () {
        const container = yield* documentContainer;

        yield* BrowserHost.mountEffect(Page, {}, container);
        yield* settled('the fail button is drawn', () => {
          return Predicate.isNotNull(container.querySelector('#fail'));
        });
        container.querySelector<HTMLElement>('#fail')?.click();
        yield* settled('the failure toast shows Failure 1', () => {
          return pipe(container.textContent, String.includes('Failure 1'));
        });

        const violations = yield* accessibilityViolations(container);

        assert.include(container.textContent, 'Failure 1');
        assert.deepStrictEqual(violations, []);
        assert.include(reducedMotionCss(), `.${styles.toast}[data-ending-style] { transition: none; }`);
      });
    });
  });
});
