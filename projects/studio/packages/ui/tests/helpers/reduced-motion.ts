import { Array, Filter, pipe, String } from 'effect';

/**
 * The CSS text of every rule in the test document's stylesheets that applies only while the person asks to reduce
 * motion (`@media (prefers-reduced-motion: reduce)`). happy-dom computes no styles, so a suite reads the declarations
 * its stylesheets make for reduced motion instead: `.<class> { animation: none; }`.
 */
export const reducedMotionCss = () => {
  return pipe(
    Array.fromIterable(document.styleSheets),
    Array.flatMap((sheet) => {
      return Array.fromIterable(sheet.cssRules);
    }),
    Array.filterMap((rule) => {
      return pipe(rule.cssText, Filter.fromPredicate(String.startsWith('@media (prefers-reduced-motion: reduce)')));
    }),
    Array.join('\n'),
  );
};
