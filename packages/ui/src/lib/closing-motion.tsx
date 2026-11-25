import { Array, Predicate } from 'effect';
import { createMixin, on } from 'remix/component';

/**
 * The attribute a disclosure carries while its closing motion plays: it is still open, so its content is still drawn,
 * and its stylesheet moves the content away under `[data-closing]`.
 */
const CLOSING = 'data-closing';

/**
 * The property whose transition is a disclosure's closing motion; the disclosure closes when it ends.
 */
const MOTION_PROPERTY = 'translate';

/**
 * Closes a disclosure for good once its closing motion is over.
 */
const settle = (details: HTMLDetailsElement) => {
  details.removeAttribute('open');
  details.removeAttribute(CLOSING);
};

/**
 * Whether the closing motion of a disclosure runs: a transition of the motion property somewhere in its content. None
 * runs where motion is reduced or its stylesheet defines none.
 */
const isMoving = (details: HTMLDetailsElement) => {
  const animations = details.getAnimations({
    subtree: true,
  });

  return Array.some(animations, (animation) => {
    return Predicate.hasProperty(animation, 'transitionProperty') && animation.transitionProperty === MOTION_PROPERTY;
  });
};

/**
 * Closes a `<details>` disclosure with its closing motion: the disclosure is marked `data-closing` and stays open
 * while its stylesheet moves its content away, and closes when that motion ends (see {@link closingMotion}). A
 * browser hides the content of a disclosure the moment it closes, so closing it directly shows no motion. Where no
 * motion runs, the disclosure closes at once.
 */
export const closeDisclosure = (details: HTMLDetailsElement) => {
  if (!details.open) {
    return;
  }

  details.toggleAttribute(CLOSING, true);

  if (!isMoving(details)) {
    settle(details);
  }
};

/**
 * Whether an event happened on the disclosure's own summary or inside it.
 */
const isOnSummary = (details: HTMLDetailsElement, event: Event) => {
  const summary = details.querySelector(':scope > summary');

  return Array.some(event.composedPath(), (target) => {
    return target === summary;
  });
};

/**
 * Takes a click on the summary of an open disclosure: it closes with its motion instead of at once, and a click
 * while it closes brings it back.
 */
const toggleWithMotion = (details: HTMLDetailsElement, event: MouseEvent) => {
  if (!details.open) {
    return;
  }

  event.preventDefault();

  if (details.hasAttribute(CLOSING)) {
    details.removeAttribute(CLOSING);

    return;
  }

  closeDisclosure(details);
};

/**
 * Mixin for a `<details>` disclosure whose content leaves with a motion: a click on its summary closes it through
 * {@link closeDisclosure}, and the end of the motion closes it for good. The stylesheet moves the content away under
 * `[data-closing]` with a transition of `translate`.
 */
export const closingMotion = createMixin<HTMLDetailsElement>(
  (handle) => {
    const listeners = [
      on<HTMLDetailsElement, 'click'>('click', (event) => {
        if (isOnSummary(event.currentTarget, event)) {
          toggleWithMotion(event.currentTarget, event);
        }
      }),
      on<HTMLDetailsElement, 'transitionend'>('transitionend', (event) => {
        if (event.propertyName === MOTION_PROPERTY && event.currentTarget.hasAttribute(CLOSING)) {
          settle(event.currentTarget);
        }
      }),
    ];

    return () => {
      return <handle.element mix={listeners} />;
    };
  },
  {
    ssr: false,
  },
);
