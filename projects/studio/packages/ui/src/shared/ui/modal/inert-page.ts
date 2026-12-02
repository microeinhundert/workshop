import { Component, Mount } from '@effect/ui';
import { Array, Effect, Equivalence, Function, MutableRef, Option, Schema, Stream } from 'effect';

/**
 * The live regions of the page that keep announcing while a modal is open: those that state their `aria-live`, such
 * as the toasts' stack. A status, alert or log of the content behind the modal is inert with it, as under a native
 * modal `<dialog>`, so no scroll container on the way to one stays live around inert content.
 */
const LIVE_REGIONS = '[aria-live]:not([aria-live="off"])';

/**
 * Whether a list holds an element, by reference: `Array.contains` compares with `Equal.equals`, which takes a DOM
 * element for a plain object and compares its own keys, so two distinct elements without own keys compare equal.
 */
const holdsElement = Array.containsWith(Equivalence.strictEqual<Element>());

/**
 * The element and every element it sits in, up to the root.
 */
const pathUp = (element: Element): readonly Element[] => {
  return Option.match(Option.fromNullOr(element.parentElement), {
    onNone: () => {
      return [element];
    },
    onSome: (parent) => {
      return [element, ...pathUp(parent)];
    },
  });
};

/**
 * Makes everything on the page around `inside` inert, as a native modal `<dialog>` does: every element beside the path
 * from the body down to `inside`, except live regions and the path down to them, and scripts. An element inert
 * already stays as it is. Returns what puts the page back.
 */
export const inertAround = (inside: Element) => {
  const body = inside.ownerDocument.body;
  const ends = [inside, ...Array.fromIterable(body.querySelectorAll(LIVE_REGIONS))];
  const kept = Array.flatMap(ends, pathUp);

  /**
   * The children of `parent`, and further down, that lead neither to `inside` nor to a live region.
   */
  const around = (parent: Element): readonly Element[] => {
    return Array.flatMap(Array.fromIterable(parent.children), (child) => {
      if (holdsElement(ends, child)) {
        return [];
      }

      if (holdsElement(kept, child)) {
        return around(child);
      }

      if (child.localName === 'script' || child.hasAttribute('inert')) {
        return [];
      }

      return [child];
    });
  };

  const made = around(body);

  Array.forEach(made, (element) => {
    element.toggleAttribute('inert', true);
  });

  return () => {
    Array.forEach(made, (element) => {
      element.removeAttribute('inert');
    });
  };
};

/**
 * The args of {@link InertPage}: whether the modal is open.
 */
interface InertPageArgs {
  readonly open: boolean;
}

/**
 * The body of {@link InertPage}: makes the page around the modal's `<dialog>` inert while `open`, and puts it back as
 * the modal starts to close, before focus goes back to the page, and when the panel goes.
 */
const holdInert = (node: Element, changes: Stream.Stream<InertPageArgs>) => {
  const restore = MutableRef.make<Option.Option<() => void>>(Option.none());

  /**
   * Puts the page back, if this modal made it inert.
   */
  const release = () => {
    Option.match(MutableRef.get(restore), {
      onNone: Function.constVoid,
      onSome: (undo) => {
        undo();
      },
    });
    MutableRef.set(restore, Option.none());
  };

  return changes.pipe(
    Stream.runForEach(({ open }) => {
      return Effect.sync(() => {
        release();

        if (open) {
          MutableRef.set(restore, Option.some(inertAround(node.closest('dialog') ?? node)));
        }
      });
    }),
    Effect.ensuring(Effect.sync(release)),
  );
};

/**
 * Keeps the page behind an open modal inert, which the panel's popup takes: no element of it takes a press, focus or
 * a search, and the browser and axe leave it out of the accessibility tree, beyond the `aria-hidden` Effect UI kit's
 * `Dialog` sets. Regions that state their `aria-live` keep announcing.
 */
export const InertPage = Mount.make(
  'InertPage',
  {
    args: {
      open: Schema.Boolean,
    },
  },
  (node: HTMLElement, _args, changes) => {
    return holdInert(node, changes).pipe(Effect.as(Component.noop));
  },
);
