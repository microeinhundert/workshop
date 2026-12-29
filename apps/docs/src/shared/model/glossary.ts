import { Array, Effect, Function, Option, Order, pipe, Predicate, Result, Schema, String } from 'effect';

import { GlossaryUnreadable } from '#src/shared/model/glossary-failures.ts';
import { frontMatter, type GeneratedPage, mdxText, pageText } from '#src/shared/model/markdown.ts';

/**
 * The file below `content/docs/` the Glossary page is written into, in the Guides tab, which only the build writes.
 */
export const GLOSSARY_FILE = '(guides)/glossary.mdx';

/**
 * The Glossary page's URL below the docs route: the Guides tab's folder adds nothing to it.
 */
export const GLOSSARY_PATH = 'glossary';

/**
 * The heading of the section of a project's glossary that holds its terms.
 */
const TERMS_SECTION = '## Language';

/**
 * The line a term's entry starts with: its name in bold, then a colon.
 */
const TERM_LINE = /^\*\*(?<name>.+)\*\*:$/u;

/**
 * Words in bold, which a glossary sets the names of its other terms in.
 */
const BOLD_WORDS = /\*\*(?<words>[^*`]+)\*\*/gu;

/**
 * The prefix of the line that names the words to avoid for a term, which is for who writes, not for who reads.
 */
const AVOID_PREFIX = '_Avoid_: ';

/**
 * The prefix of the line that says how the docs hold a term where it is not published and linked in either case.
 */
const PLACE_PREFIX = '_In the docs_: ';

/**
 * What that line may say: that the docs do not have the term, or that they link it only where it
 * is written with a capital, for a term that is a word of everyday language too.
 */
const WrittenPlaceSchema = Schema.Literals(['left out', 'with a capital']);

/**
 * Whether a text is one that line may say.
 */
const isWrittenPlace = Schema.is(WrittenPlaceSchema);

/**
 * How the docs hold a term: as its line says, or published, on the Glossary
 * page and linked in either case of its first letter, where it has none.
 */
type TermPlace = 'published' | typeof WrittenPlaceSchema.Type;

/**
 * One term of a glossary: its name, what it means as Markdown, and how the docs hold it.
 */
export interface GlossaryTerm {
  readonly definition: string;
  readonly name: string;
  readonly place: TermPlace;
}

/**
 * One entry of the glossary as written: its term and the lines below its term line.
 */
interface GlossaryEntry {
  readonly lines: readonly string[];
  readonly name: string;
}

/**
 * The lines of the section that holds the terms, below its heading up to the next section.
 */
const termsSectionLines = (glossary: string) => {
  const body = pipe(
    String.split(glossary, '\n'),
    Array.dropWhile((line) => {
      return line !== TERMS_SECTION;
    }),
    Array.drop(1),
  );

  return Array.takeWhile(body, (line) => {
    return !pipe(line, String.startsWith('## '));
  });
};

/**
 * The name of the term a line starts an entry of, none for any other line.
 */
const nameOfLine = (line: string) => {
  return pipe(
    line,
    String.match(TERM_LINE),
    Option.flatMap((match) => {
      return Option.fromUndefinedOr(match.groups?.name);
    }),
  );
};

/**
 * Whether a line starts an entry.
 */
const startsEntry = (line: string): boolean => {
  return Option.isSome(nameOfLine(line));
};

/**
 * The entry a term line starts, with the lines up to the next term line, and the lines after it.
 */
const entryFrom = ([first, ...rest]: readonly [string, ...string[]]): readonly [GlossaryEntry, readonly string[]] => {
  const [lines, following] = Array.span(rest, Predicate.not(startsEntry));

  return [
    {
      lines,
      name: Option.getOrElse(nameOfLine(first), Function.constant('')),
    },
    following,
  ];
};

/**
 * The entries of the section: each term line with the lines up to the next
 * one; lines before the first term (the section's lead) belong to none.
 */
const entries = (lines: readonly string[]) => {
  return Array.chop(Array.dropWhile(lines, Predicate.not(startsEntry)), entryFrom);
};

/**
 * How the docs hold the term of an entry: as its `_In the docs_:` line says, and published where it has none.
 */
const requirePlace = ({ lines, name }: GlossaryEntry): Result.Result<TermPlace, GlossaryUnreadable> => {
  const written = pipe(Array.findFirst(lines, String.startsWith(PLACE_PREFIX)), Option.map(String.slice(PLACE_PREFIX.length)));

  return Option.match(written, {
    onNone: Function.constant(Result.succeed('published')),
    onSome: (place) => {
      if (isWrittenPlace(place)) {
        return Result.succeed(place);
      }

      return Result.fail(
        GlossaryUnreadable.make({
          message: `GLOSSARY.md gives the term ${name} the line "${PLACE_PREFIX}${place}". Write "${pipe(WrittenPlaceSchema.literals, Array.join('" or "'))}" there, or leave the line out to publish the term.`,
        }),
      );
    },
  });
};

/**
 * Whether a line of an entry says how its term is used, not what it means.
 */
const isUsageLine = (line: string) => {
  return pipe(line, String.startsWith(AVOID_PREFIX)) || pipe(line, String.startsWith(PLACE_PREFIX));
};

/**
 * What the term of an entry means: its lines up to the first blank one, without those
 * on its use. What stands below the blank line is for the project's contributors.
 */
const definitionOf = ({ lines }: GlossaryEntry) => {
  return pipe(lines, Array.takeWhile(String.isNonEmpty), Array.filter(Predicate.not(isUsageLine)), Array.join(' '));
};

/**
 * A term from its entry.
 */
const requireTerm = (entry: GlossaryEntry): Result.Result<GlossaryTerm, GlossaryUnreadable> => {
  return Result.map(requirePlace(entry), (place) => {
    return {
      definition: definitionOf(entry),
      name: entry.name,
      place,
    };
  });
};

/**
 * The terms of a project's `GLOSSARY.md` the docs publish, in alphabetical order; or why the glossary cannot be read.
 */
export const requirePublishedTerms = (glossary: string): Result.Result<readonly GlossaryTerm[], GlossaryUnreadable> => {
  return pipe(
    Result.all(Array.map(entries(termsSectionLines(glossary)), requireTerm)),
    Result.map((terms) => {
      return pipe(
        terms,
        Array.filter(({ place }) => {
          return place !== 'left out';
        }),
        Array.sortWith((term) => {
          return String.toLowerCase(term.name);
        }, Order.String),
      );
    }),
  );
};

/**
 * The id of a term's section on the Glossary page, as the site slugs its heading.
 */
export const termAnchor = (name: string) => {
  return pipe(name, String.toLowerCase, String.replaceAll(' ', '-'));
};

/**
 * One term's section: its name as the heading, then what it means. The names of
 * other terms in it stand as plain words, which the site links to their entries.
 */
const termSection = ({ definition, name }: GlossaryTerm) => {
  return `## ${name}\n\n${mdxText(pipe(definition, String.replaceAll(BOLD_WORDS, '$<words>')))}`;
};

/**
 * The Glossary page of the given terms: a section per term.
 */
export const glossaryPage = Effect.fn('glossaryPage')(function* (terms: readonly GlossaryTerm[]) {
  const header = yield* frontMatter('Glossary', 'What the words of these docs mean, in alphabetical order.');
  const intro = 'Each of these words has one meaning in the docs. Every page links a word to its meaning here where it first uses it.';

  const page: GeneratedPage = {
    file: GLOSSARY_FILE,
    text: pageText(header, [intro, ...Array.map(terms, termSection)]),
  };

  return page;
});
