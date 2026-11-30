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
