import { Array, Function, Match, pipe, String } from 'effect';

/**
 * The wildcards of a glob, captured so that splitting a glob keeps them: a double star with its slash, a double star,
 * `*`, `?` and a `{…,…}` list.
 */
const GLOB_TOKEN = /(\*\*\/|\*\*|\*|\?|\{[^{}]*\})/u;

/**
 * The characters a regular expression reads as syntax.
 */
const SYNTAX_CHARACTER = /[.*+?^${}()|[\]\\]/gu;

/**
 * Text as a regular expression matches it literally.
 */
const escaped = String.replaceAll(SYNTAX_CHARACTER, globalThis.String.raw`\$&`);

/**
 * The regular expression text of a `{a,b}` list: its alternatives, each matched as plain text.
 */
const alternatives = (token: string) => {
  return pipe(
    token,
    String.slice(1, -1),
    String.split(','),
    Array.map((alternative) => {
      return escaped(alternative);
    }),
    Array.join('|'),
    (joined) => {
      return `(?:${joined})`;
    },
  );
};

/**
 * The regular expression text of one part of a glob: a wildcard, or plain text between them.
 */
const tokenPattern = (token: string) => {
  return Match.value(token).pipe(
    Match.when('**/', Function.constant('(?:.*/)?')),
    Match.when('**', Function.constant('.*')),
    Match.when('*', Function.constant('[^/]*')),
    Match.when('?', Function.constant('[^/]')),
    Match.when(String.startsWith('{'), alternatives),
    Match.orElse(escaped),
  );
};

/**
 * Whether a slash-separated path, such as a file relative to a folder or a branch name, matches a glob: `*` and `?`
 * match within one segment, a double star across segments (followed by a slash, it also matches no folder) and
 * `{a,b}` either alternative; the whole path must match.
 */
export const matchesGlob = (glob: string) => {
  const pattern = new RegExp(`^${pipe(glob, String.split(GLOB_TOKEN), Array.map(tokenPattern), Array.join(''))}$`, 'u');

  return (path: string) => {
    return pattern.test(path);
  };
};

/**
 * Whether a path matches at least one of the given globs.
 */
export const matchesAnyGlob = (globs: readonly string[]) => {
  const matchers = Array.map(globs, matchesGlob);

  return (path: string) => {
    return Array.some(matchers, (matches) => {
      return matches(path);
    });
  };
};
