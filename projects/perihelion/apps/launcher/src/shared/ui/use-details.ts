import { type PointerEvent, useEffect, useState } from 'react';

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
  readonly show: () => void;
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
 * Details that are shown while they are asked for. Escape hides them, wherever the keyboard is, and nothing else then.
 */
export const useDetails = (): Details => {
  const [isShown, setShown] = useState(false);

  /**
   * Hides the details.
   */
  const hide = () => {
    setShown(false);
  };

  useEffect(() => {
    const watch = new AbortController();

    if (isShown) {
      takeEscape(watch.signal, () => {
        setShown(false);
      });
    }

    return () => {
      watch.abort();
    };
  }, [isShown]);

  return {
    hide,
    hideAfterPointer: ({ currentTarget, pointerType }) => {
      if (pointerType === 'mouse' && !currentTarget.matches(':focus-within')) {
        hide();
      }
    },
    isShown,
    show: () => {
      setShown(true);
    },
  };
};
