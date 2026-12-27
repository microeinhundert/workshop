import { Function, Match } from 'effect';
import { type PointerEvent, useEffect, useState } from 'react';

/**
 * How details stand: hidden, still hidden while the pointer has come over them and not moved yet, or shown.
 */
type DetailsState = 'hidden' | 'met' | 'shown';

/**
 * Whether details beside something are shown, and what shows and hides them.
 */
interface Details {
  readonly hide: () => void;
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
 * Keeps how details stand. Escape hides them while they are shown.
 */
const useDetailsState = () => {
  const [state, setState] = useState<DetailsState>('hidden');
  const isShown = state === 'shown';

  useEffect(() => {
    const watch = new AbortController();

    if (isShown) {
      takeEscape(watch.signal, () => {
        setState('hidden');
      });
    }

    return () => {
      watch.abort();
    };
  }, [isShown]);

  return {
    isShown,
    setState,
  };
};

/**
 * Details that are shown while they are asked for. Escape hides them, wherever the keyboard is, and nothing else then.
 */
export const useDetails = (): Details => {
  const { isShown, setState } = useDetailsState();

  return {
    hide: () => {
      setState('hidden');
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
