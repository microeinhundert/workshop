import { Predicate } from 'effect';
import { useLayoutEffect, useRef } from 'react';

/**
 * Hands the focus on when the element leaves the page with it: an entry that is ticked goes to another list, and the
 * keyboard would start again at the top of the page. The name of the part takes it, or else that of the page.
 */
export const useKeptFocus = <Kind extends HTMLElement>() => {
  const ref = useRef<Kind>(null);

  useLayoutEffect(() => {
    const element = ref.current;

    return () => {
      if (Predicate.isNull(element) || document.activeElement !== element) {
        return;
      }

      const place = element.closest('header, section') ?? document;
      place.querySelector<HTMLHeadingElement>('h1, h2')?.focus();
    };
  }, []);

  return ref;
};
