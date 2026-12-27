import { type RefCallback, useCallback, useState } from 'react';

/**
 * What is measured of an element, and where to put it.
 */
interface Measured<Value> {
  readonly ref: RefCallback<HTMLDivElement>;
  readonly value: Value;
}

/**
 * Measures an element once it is laid out, and again whenever its size or the window's changes. `measure` stays the
 * same function for as long as it measures the same.
 */
export const useMeasured = <Value>(initial: Value, measure: (element: HTMLDivElement) => Value): Measured<Value> => {
  const [value, setValue] = useState(initial);

  const ref = useCallback(
    (element: HTMLDivElement) => {
      const observer = new ResizeObserver(() => {
        setValue(measure(element));
      });

      setValue(measure(element));
      observer.observe(element);
      observer.observe(document.documentElement);

      return () => {
        observer.disconnect();
      };
    },
    [measure],
  );

  return {
    ref,
    value,
  };
};
