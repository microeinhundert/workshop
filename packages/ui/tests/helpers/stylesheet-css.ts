import { Array, pipe } from 'effect';

/**
 * The CSS text of every rule in the test document's stylesheets, one rule per line. happy-dom computes no styles, so a
 * suite reads the declarations its stylesheets make instead: `.<class>::before { pointer-events: none; }`.
 */
export const stylesheetCss = () => {
  return pipe(
    Array.fromIterable(document.styleSheets),
    Array.flatMap((sheet) => {
      return Array.fromIterable(sheet.cssRules);
    }),
    Array.map((rule) => {
      return rule.cssText;
    }),
    Array.join('\n'),
  );
};
