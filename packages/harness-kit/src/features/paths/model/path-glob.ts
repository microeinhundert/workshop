import { Array, Function, Match, Option, pipe, String } from 'effect';

/**
 * The characters a glob writes literally that a regular expression reads as syntax.
 */
const REGEXP_SYNTAX = /[$()+.[\\\]^|]/gu;

/**
 * One piece of a glob: `**` with the slash after it, `**`, `*`, `?`, a `{a,b}` choice, or literal text.
 */
const GLOB_TOKEN = /\*\*\/|\*\*|\*|\?|\{[^{}]*\}|[^*?{]+|\{/gu;

/**
 * A `{a,b}` choice of a glob.
 */
const CHOICE = /^\{.+\}$/u;

/**
 * The regular expression text of a literal piece of a glob.
 */
const literal = (text: string) => {
  return pipe(text, String.replaceAll(REGEXP_SYNTAX, globalThis.String.raw`\$&`));
};

/**
 * The regular expression text of a `{a,b}` choice: either text, literally.
 */
const choicePattern = (token: string) => {
  const choices = pipe(token, String.slice(1, -1), String.split(','), Array.map(literal));

  return `(?:${Array.join(choices, '|')})`;
};

/**
 * The regular expression text of one piece of a glob: `**` and the slash after it any folders (none included), `**`
 * anything, `*` and `?` within one segment, `{a,b}` either text.
 */
const tokenPattern = (token: string) => {
  return Match.value(token).pipe(
    Match.when('**/', Function.constant('(?:.*/)?')),
    Match.when('**', Function.constant('.*')),
    Match.when('*', Function.constant('[^/]*')),
    Match.when('?', Function.constant('[^/]')),
    Match.when((piece) => {
      return CHOICE.test(piece);
    }, choicePattern),
    Match.orElse(literal),
  );
};

/**
 * The regular expression a glob over a path relative to a folder stands for: `*` and `?` stay within one segment, `**`
 * crosses segments, `**` with the slash after it also matches no folder at all (so `**` + `/kustomization.yaml` matches
 * one at the top), and `{a,b}` matches either text.
 */
export const globPattern = (glob: string) => {
  const tokens = pipe(glob, String.match(GLOB_TOKEN), Option.getOrElse(Array.empty<string>));

  return new RegExp(`^${Array.join(Array.map(tokens, tokenPattern), '')}$`, 'u');
};

/**
 * Whether a path relative to a folder (segments joined by `/`) matches one of the globs.
 */
export const matchesAnyGlob = (globs: readonly string[], relative: string) => {
  return Array.some(globs, (glob) => {
    return globPattern(glob).test(relative);
  });
};
