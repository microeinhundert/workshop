import { Array, Function, Option, pipe, String } from 'effect';

/**
 * A wikitext link, `[[target|text]]` or `[[text]]`, whose target may start with a colon and interwiki or namespace
 * prefixes such as `:en:`.
 */
const WIKITEXT_LINK = /\[\[([^[\]]*)\]\]/gu;

/**
 * The prefixes in front of a link's target, such as `:en:` or `Category:`.
 */
const TARGET_PREFIXES = /^:?(?:[\p{L}-]+:)+/u;

/**
 * The text a wikitext link shows: its label after the last bar, or its target without the prefixes in front of it.
 */
const linkText = (link: string) => {
  const [target, ...labels] = String.split(link, '|');
  const label = pipe(Array.last(labels), Option.getOrElse(Function.constant('')), String.trim);

  if (String.isNonEmpty(label)) {
    return label;
  }

  return pipe(target ?? '', String.replace(TARGET_PREFIXES, ''), String.trim);
};

/**
 * A Commons description's wikitext links as their text, so `[[:en:Carinthia|Kärnten]]` reads `Kärnten`.
 */
export const wikitextLinksAsText = (text: string) => {
  const links = pipe(text, String.matchAll(WIKITEXT_LINK), Array.fromIterable);

  return Array.reduce(links, text, (resolved, match) => {
    return pipe(resolved, String.replaceAll(match[0], linkText(match[1] ?? '')));
  });
};
