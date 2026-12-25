import { type ReactElement, useEffect } from 'react';

/**
 * Marks the document with `data-pointer` from the moment the reader presses a pointer until the next key of theirs, so
 * that the stylesheet draws the focus ring for the keyboard alone: `:focus-visible` also matches an element a script
 * focuses at a press of the mouse, as the tabs do. It renders nothing.
 */
export const PointerMark = (): null | ReactElement => {
  useEffect(() => {
    const { documentElement } = document;
    const listening = new AbortController();

    document.addEventListener(
      'pointerdown',
      () => {
        documentElement.toggleAttribute('data-pointer', true);
      },
      {
        capture: true,
        signal: listening.signal,
      },
    );

    document.addEventListener(
      'keydown',
      () => {
        documentElement.toggleAttribute('data-pointer', false);
      },
      {
        capture: true,
        signal: listening.signal,
      },
    );

    return () => {
      listening.abort();
    };
  }, []);

  return null;
};
