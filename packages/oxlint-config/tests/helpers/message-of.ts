import { Option } from 'effect';
import type { Rule } from 'vite-plus/lint/plugins';

/**
 * The template of one message of a rule, by its id, as the rule declares it in `meta.messages`: a test asserts what the
 * template names (its fix, an accepted shape) without a missing message reading as an absent value. A missing id fails
 * the test.
 */
export const messageOf = (rule: Rule, id: string): string => {
  return Option.fromNullishOr(rule.meta?.messages?.[id]).pipe(
    Option.getOrThrowWith(() => {
      return new Error(`the rule declares no message '${id}'`);
    }),
  );
};
