import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Function, Option, pipe, String } from 'effect';

import stylesheet from '#src/shared/ui/tokens.css?raw';

/**
 * A token of the design system, as its stylesheet defines it.
 */
export interface Token {
  /**
   * Its name, with the two dashes.
   */
  readonly name: string;
  /**
   * What the stylesheet writes, on one line.
   */
  readonly value: string;
}

/**
 * Tokens that stand together in the stylesheet, and what the comment over them says.
 */
export interface TokenGroup {
  /**
   * What they are for, by paragraph.
   */
  readonly explanation: readonly string[];
  /**
   * What they are called: the words of the comment up to its first colon.
   */
  readonly name: string;
  readonly tokens: readonly Token[];
}

/**
 * A page about the tokens.
 */
export type TokenPage = 'colour' | 'movement' | 'sizes' | 'spacing' | 'strokes' | 'type';

/**
 * The page a token is shown on, by the first word of its name. Every other token is a size.
 */
const PAGES = LookupTable.make({
  color: 'colour',
  colors: 'colour',
  control: 'type',
  dim: 'colour',
  display: 'type',
  ease: 'movement',
  face: 'type',
  lead: 'type',
  space: 'spacing',
  stroke: 'strokes',
  text: 'type',
  time: 'movement',
  voice: 'type',
  wait: 'movement',
});

/**
 * The first block of the document's root, which defines the tokens. The
 * later ones only change some, where a reader asks for something else.
 */
const ROOT_BLOCK = /:root \{\n(?<body>[\s\S]*?)\n\}/u;

/**
 * A comment, and the definitions up to the next one.
 */
const GROUP = /\/\*\*(?<comment>[\s\S]*?)\*\/(?<definitions>[^/]*(?:\/(?!\*)[^/]*)*)/gu;

/**
 * A definition of a token.
 */
const DEFINITION = /(?<name>--[\w-]+):\s*(?<value>[^;]+);/gu;

/**
 * What a comment calls its tokens, and the rest of it.
 */
const NAMED = /^(?<name>[^:]+): (?<rest>[\s\S]+)$/u;

/**
 * Every match of the pattern, as the text of its named groups.
 */
const matchesOf = (text: string, pattern: RegExp) => {
  return pipe(
    text,
    String.matchAll(pattern),
    Array.fromIterable,
    Array.map(({ groups }) => {
      return groups ?? {};
    }),
  );
};

/**
 * Text on one line.
 */
const onOneLine = (text: string): string => {
  return pipe(text, String.replaceAll(/\s+/gu, ' '), String.trim);
};

/**
 * The paragraphs of a comment, without the stars at its edge.
 */
const paragraphsOf = (comment: string): Array.NonEmptyArray<string> => {
  return pipe(comment, String.replaceAll(/\n[ \t]*\* ?/gu, '\n'), String.trim, String.split(/\n\s*\n/u), Array.map(onOneLine));
};

/**
 * A comment and the definitions below it as a group. A comment that names nothing is called by its first sentence.
 */
const groupOf = ({ comment = '', definitions = '' }: { readonly [key: string]: string }): TokenGroup => {
  const [first, ...others] = paragraphsOf(comment);
  const { name = first, rest = '' } = NAMED.exec(first)?.groups ?? {};

  return {
    explanation: Array.filter([String.capitalize(rest), ...others], String.isNonEmpty),
    name,
    tokens: Array.map(matchesOf(definitions, DEFINITION), ({ name: token = '', value = '' }) => {
      return {
        name: token,
        value: onOneLine(value),
      };
    }),
  };
};

/**
 * Every token of the design system, in the groups its stylesheet
 * makes: what a page says of a token is what stands beside the token.
 */
export const TOKEN_GROUPS: readonly TokenGroup[] = pipe(
  stylesheet,
  String.match(ROOT_BLOCK),
  Option.flatMapNullishOr(({ groups }) => {
    return groups?.body;
  }),
  Option.getOrThrow,
  (body) => {
    return matchesOf(body, GROUP);
  },
  Array.map(groupOf),
);

/**
 * The first word of a token's name.
 */
export const wordOf = ({ name }: Token): string => {
  return pipe(name, String.slice(2), String.split('-'), Array.headNonEmpty);
};

/**
 * The page a group of tokens is shown on.
 */
const pageOf = ({ tokens }: TokenGroup): string => {
  return pipe(
    Array.head(tokens),
    Option.flatMap((token) => {
      return PAGES.lookup(wordOf(token));
    }),
    Option.getOrElse(Function.constant('sizes')),
  );
};

/**
 * The groups of tokens a page shows.
 */
export const groupsOn = (page: TokenPage): readonly TokenGroup[] => {
  return Array.filter(TOKEN_GROUPS, (group) => {
    return pageOf(group) === page;
  });
};
