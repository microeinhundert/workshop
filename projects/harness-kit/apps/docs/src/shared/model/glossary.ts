import { frontMatter, type GeneratedPage, mdxText, pageText } from '@microeinhundert/docs/shared/model/markdown.ts';
import { Array, Effect, Function, Option, pipe, String } from 'effect';

/**
 * The file below `content/docs/` the Glossary page is written into, which only the build writes.
 */
export const GLOSSARY_FILE = 'glossary.mdx';

/**
 * The heading of the repository glossary's section that holds harness-kit's terms; the sections before it are the
 * Studio's.
 */
const HARNESS_SECTION = '## Agent harness';

/**
 * The line a term's entry starts with: its name in bold, then a colon.
 */
const TERM_LINE = /^\*\*(?<term>.+)\*\*:$/u;

/**
 * The prefix of the line that names the words the docs avoid for a term.
 */
const AVOID_PREFIX = '_Avoid_: ';

/**
 * One term of the glossary: its name, what it means, and the words the docs avoid for it (empty when there are none).
 */
export interface GlossaryTerm {
  readonly avoid: string;
  readonly definition: string;
  readonly term: string;
}

/**
 * The lines of the glossary's harness section, below its heading up to the next section.
 */
const harnessSectionLines = (glossary: string) => {
  const lines = String.split(glossary, '\n');

  const body = pipe(
    lines,
    Array.dropWhile((line) => {
      return line !== HARNESS_SECTION;
    }),
    Array.drop(1),
  );

  return Array.takeWhile(body, (line) => {
    return !pipe(line, String.startsWith('## '));
  });
};

/**
 * One entry of the glossary as written: its term and the lines below its term line.
 */
interface GlossaryEntry {
  readonly lines: readonly string[];
  readonly term: string;
}

/**
 * The term a line starts an entry with, none for any other line.
 */
const termOfLine = (line: string) => {
  return pipe(
    line,
    String.match(TERM_LINE),
    Option.flatMap((match) => {
      return Option.fromUndefinedOr(match.groups?.term);
    }),
  );
};

/**
 * The entries with one more line of the section: a new entry for a term line, else the line added to the last entry;
 * lines before the first term (the section's lead) belong to none.
 */
const withLine = (found: readonly GlossaryEntry[], line: string): readonly GlossaryEntry[] => {
  return Option.match(termOfLine(line), {
    onNone: () => {
      return Option.match(Array.last(found), {
        onNone: Function.constant(found),
        onSome: (entry) => {
          return [
            ...Array.dropRight(found, 1),
            {
              lines: [...entry.lines, line],
              term: entry.term,
            },
          ];
        },
      });
    },
    onSome: (term) => {
      return [
        ...found,
        {
          lines: [],
          term,
        },
      ];
    },
  });
};

/**
 * The entries of a section: each term line with the lines up to the next one.
 */
const entries = (lines: readonly string[]) => {
  return Array.reduce(lines, Array.empty<GlossaryEntry>(), withLine);
};

/**
 * A term from its entry: the words it avoids from its `_Avoid_:` line, and its other lines up to the first blank one as
 * its definition.
 */
const termOf = ({ lines, term }: GlossaryEntry): GlossaryTerm => {
  const body = Array.takeWhile(lines, String.isNonEmpty);

  const avoid = pipe(Array.findFirst(body, String.startsWith(AVOID_PREFIX)), Option.map(String.slice(AVOID_PREFIX.length)), Option.getOrElse(Function.constant('')));

  const definition = pipe(
    body,
    Array.filter((line) => {
      return !pipe(line, String.startsWith(AVOID_PREFIX));
    }),
    Array.join(' '),
  );

  return {
    avoid,
    definition,
    term,
  };
};

/**
 * The terms of harness-kit in the repository's `GLOSSARY.md`, in its order.
 */
export const glossaryTerms = (glossary: string): readonly GlossaryTerm[] => {
  return Array.map(entries(harnessSectionLines(glossary)), termOf);
};

/**
 * The id of a term's section on the Glossary page, as the site slugs its heading.
 */
export const termAnchor = (term: string) => {
  return pipe(term, String.toLowerCase, String.replaceAll(' ', '-'));
};

/**
 * One term's section: its name as the heading, its definition, and the words the docs avoid for it.
 */
const termSection = ({ avoid, definition, term }: GlossaryTerm) => {
  const section = `## ${term}\n\n${mdxText(definition)}`;

  if (String.isEmpty(avoid)) {
    return section;
  }

  return `${section}\n\nNot to be called: ${mdxText(avoid)}.`;
};

/**
 * The Glossary page, generated from the repository's `GLOSSARY.md`: a section per term of harness-kit.
 */
export const glossaryPage = Effect.fn('glossaryPage')(function* (glossary: string) {
  const header = yield* frontMatter('Glossary', 'The words the docs use for what harness-kit is made of, each with what it means and the words the docs avoid for it.');
  const intro = 'The docs use these words in one sense each. A page links a term to its entry here where it first uses it.';

  const page: GeneratedPage = {
    file: GLOSSARY_FILE,
    text: pageText(header, [intro, ...Array.map(glossaryTerms(glossary), termSection)]),
  };

  return page;
});
