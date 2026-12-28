import { Boolean } from 'effect';
import { useEffect, useEffectEvent } from 'react';

/**
 * Whether a key is Escape alone, and not one that ends the writing of a character.
 */
const isEscape = ({ altKey, ctrlKey, isComposing, key, metaKey, shiftKey }: KeyboardEvent): boolean => {
  return key === 'Escape' && !Boolean.some([altKey, ctrlKey, metaKey, shiftKey, isComposing]);
};

/**
 * Takes the Escape key for this alone while it may, wherever the keyboard is: nothing else hears of that key then. The
 * library's `useKeyboard` hears only of the keys pressed inside an element.
 */
export const useEscape = (isTaken: boolean, onEscape: () => void) => {
  const escape = useEffectEvent(onEscape);

  useEffect(() => {
    const listening = new AbortController();

    if (isTaken) {
      addEventListener(
        'keydown',
        (event) => {
          if (isEscape(event)) {
            event.stopPropagation();
            escape();
          }
        },
        {
          capture: true,
          signal: listening.signal,
        },
      );
    }

    return () => {
      listening.abort();
    };
  }, [isTaken]);
};
