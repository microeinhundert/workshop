import { Array, Function, Match } from 'effect';
import { type FocusEvent, type PointerEvent, type RefObject, useEffect, useRef, useState } from 'react';

/**
 * How details stand: hidden, still hidden while the pointer has come over them and not moved yet, or shown.
 */
type DetailsState = 'hidden' | 'met' | 'shown';

/**
 * Whether details beside something are shown, and what shows and hides them.
 */
interface Details {
  /**
   * Holds the button they stand beside, which takes the keyboard back from them.
   */
  readonly buttonRef: RefObject<HTMLButtonElement | null>;
  /**
   * Hides them once the keyboard is on something else than the button and them.
   */
  readonly hideAfterFocus: (event: FocusEvent) => void;
  /**
   * Hides them as the pointer leaves. A finger that is lifted has tapped and not left, and what the keyboard is on
   * keeps them.
   */
  readonly hideAfterPointer: (event: PointerEvent) => void;
  readonly isShown: boolean;
  /**
   * Notes that the pointer is over them, by its own movement or by theirs.
   */
  readonly meetPointer: () => void;
  readonly show: () => void;
  /**
   * Shows them as the pointer moves, once each time it has come: what glides under a pointer that rests was not asked
   * for, and what Escape has hidden stays hidden.
   */
  readonly showUnderPointer: () => void;
}

/**
 * Tells of a press on anything but the button and the details beside it, until the signal ends it.
 */
const watchElsewhere = (signal: AbortSignal, { current }: Details['buttonRef'], onElsewhere: () => void) => {
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (!Array.contains(event.composedPath(), current?.parentElement)) {
        onElsewhere();
      }
    },
    {
      signal,
    },
  );
};

/**
 * Takes the Escape key for this alone until the signal ends it, wherever the keyboard is: the window closes a page with
 * the same key.
 */
const takeEscape = (signal: AbortSignal, onEscape: () => void) => {
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onEscape();
      }
    },
    {
      capture: true,
      signal,
    },
  );
};

/**
 * How details stand once the pointer is over them.
 */
const met = Match.type<DetailsState>().pipe(Match.withReturnType<DetailsState>(), Match.when('shown', Function.constant('shown')), Match.whenOr('hidden', 'met', Function.constant('met')), Match.exhaustive);

/**
 * How details stand once the pointer moves over them.
 */
const shownFrom = Match.type<DetailsState>().pipe(Match.withReturnType<DetailsState>(), Match.when('hidden', Function.constant('hidden')), Match.whenOr('met', 'shown', Function.constant('shown')), Match.exhaustive);

/**
 * Gives the keyboard to the button where it is on the details beside it, which are about to go.
 */
const takeKeyboardBack = (button: HTMLButtonElement | null) => {
  if (button?.parentElement?.matches(':focus-within') === true) {
    button.focus();
  }
};

/**
 * Keeps how details stand. They show themselves once they have an answer. Escape hides them while they are shown, and
 * so does a press on something else.
 */
const useDetailsState = (buttonRef: RefObject<HTMLButtonElement | null>, isAnswer: boolean) => {
  const [state, setState] = useState<DetailsState>('hidden');
  const [wasAnswer, setWasAnswer] = useState(isAnswer);
  const isShown = state === 'shown';

  // What is shown follows as the answer comes. React renders again at once.
  if (isAnswer !== wasAnswer) {
    setWasAnswer(isAnswer);
    setState(isAnswer ? 'shown' : state);
  }

  useEffect(() => {
    const watch = new AbortController();

    if (isShown) {
      takeEscape(watch.signal, () => {
        // The focus shows them, so they are hidden after it.
        takeKeyboardBack(buttonRef.current);
        setState('hidden');
      });
      watchElsewhere(watch.signal, buttonRef, () => {
        setState('hidden');
      });
    }

    return () => {
      watch.abort();
    };
  }, [buttonRef, isShown]);

  return {
    isShown,
    setState,
  };
};

/**
 * Details that are shown while they are asked for, and as they come to hold the answer to something the person did,
 * wherever that person is by then. Escape hides them, wherever the keyboard is, and nothing else then.
 */
export const useDetails = (isAnswer: boolean): Details => {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { isShown, setState } = useDetailsState(buttonRef, isAnswer);

  return {
    buttonRef,
    hideAfterFocus: ({ currentTarget, relatedTarget }) => {
      if (!currentTarget.contains(relatedTarget)) {
        setState('hidden');
      }
    },
    hideAfterPointer: ({ currentTarget, pointerType }) => {
      if (pointerType === 'mouse' && !currentTarget.matches(':focus-within')) {
        setState('hidden');
      }
    },
    isShown,
    meetPointer: () => {
      setState(met);
    },
    show: () => {
      setState('shown');
    },
    showUnderPointer: () => {
      setState(shownFrom);
    },
  };
};
