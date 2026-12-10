import { Array, Effect, Predicate, String } from 'effect';

import type { Check, Finding } from '#src/features/check/model/check.ts';

/**
 * The text an entry gives every Violation of its Check.
 */
export interface EntryText {
  /**
   * Replaces the fix of every Violation of the Check.
   */
  readonly hint?: string;
  /**
   * The document every Violation names after its fix.
   */
  readonly ruleDoc?: string;
}

/**
 * The fix an entry's text gives a finding: the entry's `hint` in place of the Check's own fix, then `ruleDoc`, named
 * once.
 */
const entryFix = (text: EntryText, fix: string) => {
  const chosen = text.hint ?? fix;

  if (Predicate.isUndefined(text.ruleDoc) || String.includes(chosen, text.ruleDoc)) {
    return chosen;
  }

  return `${chosen}\nSee ${text.ruleDoc}.`;
};

/**
 * A Check whose findings carry the entry's `hint` and `ruleDoc`; a Check of an entry that gives neither stays as it is.
 */
export const withEntryText = (check: Check, text: EntryText): Check => {
  if (Predicate.isUndefined(text.hint) && Predicate.isUndefined(text.ruleDoc)) {
    return check;
  }

  return {
    ...check,
    run: (context) => {
      return Effect.map(check.run(context), (findings) => {
        return Array.map(findings, (finding): Finding => {
          return {
            ...finding,
            fix: entryFix(text, finding.fix),
          };
        });
      });
    },
  };
};
