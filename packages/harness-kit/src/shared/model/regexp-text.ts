import { Function, Result, Schema } from 'effect';

import { unexpressedCheck } from '#src/shared/model/json-schema-check.ts';

/**
 * The check that a configured text compiles as a regular expression (with the `u` flag) once `fill` has filled in what
 * stands for a part of it (`{issue_url}` of a PR-body first line); the identity for a plain pattern.
 */
export const compilesAsRegExp = (fill: (text: string) => string) => {
  return Schema.makeFilter(
    (text: string) => {
      const compiled = Result.try(() => {
        return new RegExp(fill(text), 'u');
      });

      return Result.isSuccess(compiled) || `is not a regular expression: ${text}`;
    },
    {
      toJsonSchema: unexpressedCheck,
    },
  );
};

/**
 * A regular expression as a configuration (or a tracker's capabilities) writes it, compiled with the `u` flag; one that
 * does not compile is refused when it is decoded, so a Policy never meets it at run time. The brand marks a text that
 * passed the check, which `checkedRegExp` requires.
 */
export const RegExpTextSchema = Schema.NonEmptyString.check(compilesAsRegExp(Function.identity)).pipe(Schema.brand('RegExpText'));

/**
 * A regular expression text that compiles.
 */
export type RegExpText = typeof RegExpTextSchema.Type;

/**
 * A text built around a checked one, kept checked: `around` puts the checked text in a group of a pattern that compiles
 * whatever group stands there (`^(?:${text})$`, a PR-body first line whose `{issue_url}` check filled in a group), so
 * the result compiles too and is branded without compiling it again.
 */
export const wrapped = (text: RegExpText, around: (text: RegExpText) => string): RegExpText => {
  return RegExpTextSchema.make(around(text), {
    disableChecks: true,
  });
};

/**
 * The regular expression a checked text stands for, compiled with the `u` flag and the given others (`g`). The one
 * place that compiles a pattern from configuration, so `studio/no-unchecked-dynamic-regexp` lets it build one from text
 * it cannot see: the brand says `RegExpTextSchema` checked the text, or `wrapped` built it around a checked one.
 */
export const checkedRegExp = (text: RegExpText, flags = ''): RegExp => {
  return new RegExp(text, `u${flags}`);
};
