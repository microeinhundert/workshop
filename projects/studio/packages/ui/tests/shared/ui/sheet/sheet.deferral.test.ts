import { UiSchema } from '@effect/ui';
import { BrowserHost, Html } from '@effect/ui/html';
import { assert, describe, it } from '@effect/vitest';
import { settled } from '@microeinhundert/test-kit/features/views/lib/component-views.ts';
import { documentContainer } from '@microeinhundert/test-kit/features/views/lib/document-container.ts';
import { Array, Effect, Function, MutableRef, Option, Predicate, Schema } from 'effect';

import { Sheet, SheetPanel } from '#src/shared/ui/sheet/sheet.ts';
import { studioTokens } from '#tests/helpers/studio-tokens.ts';

import styles from '#src/shared/ui/sheet/sheet.module.css';

/**
 * What the viewer under test hears: its sheet asked to open or to close.
 */
const ViewerMessage = UiSchema.TaggedEnum({
  RequestedCloseSheet: {},
  RequestedOpenSheet: {},
});

/**
 * A viewer whose details open in a sheet from their trigger.
 */
const Viewer = Html.component({
  message: ViewerMessage,
  model: Schema.Boolean,
  name: 'Viewer',
}).make({
  init: Function.constFalse,
  update: {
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
          SheetPanel(h, {
            parts: drawer,
            props: {
              closeLabel: 'Close details',
              label: 'Details',
            },
            view: [h.p.children('A lighthouse at dusk.')],
          }),
        );
      },
    });
  },
});

/**
 * One state of the page: whether the sheet is drawn, whether the kit holds it at its starting style, and whether its
 * content is drawn.
 */
interface SheetState {
  readonly hasContent: boolean;
  readonly isDrawn: boolean;
  readonly isStarting: boolean;
}

/**
 * The state of the page now.
 */
const sheetState = (): SheetState => {
  const sheet = document.querySelector<HTMLElement>(`.${styles.sheet}`);

  return {
    hasContent: Predicate.isNotNull(document.querySelector(`.${styles.sheet} p`)),
    isDrawn: Predicate.isNotNull(sheet),
    isStarting: Predicate.isNotUndefined(sheet?.dataset.startingStyle),
  };
};

/**
 * Whether the sheet was drawn and no longer carries the starting style.
 */
const isShown: Predicate.Predicate<SheetState> = ({ isDrawn, isStarting: starting }) => {
  return isDrawn && !starting;
};

/**
 * Whether the sheet still carries the starting style.
 */
const isStarting: Predicate.Predicate<SheetState> = ({ isStarting: starting }) => {
  return starting;
};

/**
 * Whether the sheet holds its content.
 */
const hasContent: Predicate.Predicate<SheetState> = ({ hasContent: content }) => {
  return content;
};

/**
 * Mounts the viewer under the Studio's tokens for as long as the scope lives, and records the page's state each time
 * the browser delivers the changes made to it: a `MutationObserver` reports once per microtask checkpoint, so a state
 * the page passes through and leaves before that checkpoint is not recorded, while every state a frame could paint is.
 */
const watchedViewer = Effect.gen(function* () {
  yield* studioTokens;
  const container = yield* documentContainer;

  yield* BrowserHost.mountEffect(Viewer, {}, container);
  yield* settled('the details trigger is drawn', () => {
    return Predicate.isNotNull(document.querySelector('#details'));
  });

  const states = MutableRef.make<readonly SheetState[]>([]);

  yield* Effect.acquireRelease(
    Effect.sync(() => {
      const observer = new MutationObserver(() => {
        MutableRef.update(states, Array.append(sheetState()));
      });

      observer.observe(document.body, {
        attributes: true,
        childList: true,
        subtree: true,
      });

      return observer;
    }),
    (observer) => {
      return Effect.sync(() => {
        observer.disconnect();
      });
    },
  );

  return states;
});

describe('Sheet in the browser, as it opens', () => {
  it.live('holds its content back while the kit holds it at its starting style, and draws it as the sheet comes in', () => {
    return Effect.gen(function* () {
      const states = yield* watchedViewer;

      Option.getOrThrow(Option.fromNullOr(document.querySelector<HTMLElement>('#details'))).click();
      yield* settled('the sheet shows its deferred content', () => {
        return Predicate.isNotNull(document.querySelector(`.${styles.sheet}:not([data-starting-style]) p`));
      });
      const seen = MutableRef.get(states);

      assert.deepStrictEqual(
        {
          contentWhileStarting: Array.some(seen, Predicate.and(isStarting, hasContent)),
          shownWithContent: Array.some(seen, Predicate.and(isShown, hasContent)),
          shownWithoutContent: Array.some(seen, Predicate.and(isShown, Predicate.not(hasContent))),
          startedEmpty: Array.some(seen, Predicate.and(isStarting, Predicate.not(hasContent))),
        },
        {
          contentWhileStarting: false,
          shownWithContent: true,
          shownWithoutContent: false,
          startedEmpty: true,
        },
      );
    });
  });
});
