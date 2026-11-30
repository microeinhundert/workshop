import { Result, Schema } from 'effect';

/**
 * A regular expression as a configuration writes it, compiled with the `u` flag; one that does not compile is refused
 * when the configuration is decoded, so a Policy never meets it at run time.
 */
export const RegExpTextSchema = Schema.NonEmptyString.check(
  Schema.makeFilter((text) => {
    const compiled = Result.try(() => {
      return new RegExp(text, 'u');
    });

    return Result.isSuccess(compiled) || `is not a regular expression: ${text}`;
  }),
);

/**
 * The regular expression a checked configuration text stands for, compiled with the `u` flag: the text of a
 * `RegExpTextSchema` or `CommandPatternSchema` field, which refused it at decoding unless it compiles, or such a text
 * wrapped in a group (`^(?:${text})$`). The one place that compiles a pattern from configuration, so
 * `studio/no-unchecked-dynamic-regexp` lets it build one from text it cannot see.
 */
export const checkedRegExp = (text: string): RegExp => {
  return new RegExp(text, 'u');
};
