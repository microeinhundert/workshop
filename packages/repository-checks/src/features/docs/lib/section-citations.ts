import { Array, Function, HashMap, Match, Option, pipe, Predicate, String } from 'effect';

/**
 * A reference to a section of a document: the document as written (empty for the document that holds a link), the
 * anchor, and the line it stands on, numbered from 1.
 */
export interface SectionReference {
  readonly anchor: string;
  readonly line: number;
  readonly target: string;
}

/**
 * The start of a code fence, which opens or closes a code block.
 */
const FENCE = /^\s*(?:```|~~~)/u;

/**
 * An ATX heading: its text, without the closing hashes.
 */
const HEADING = /^#{1,6}\s+(.*?)(?:\s+#+)?\s*$/u;

/**
 * An explicit anchor in a document: `<a id="…">` or `<a name="…">`.
 */
const EXPLICIT_ANCHOR = /<a\s+(?:id|name)="([^"]+)"/gu;

/**
 * A Markdown link that names a section: its target before the `#`, and the anchor.
 */
const SECTION_LINK = /\]\(([^)\s#]*)#([^)\s]+)\)/gu;

/**
 * A citation of a section in code: a path written from the repository root to a Markdown or MDX document, then
 * `#<anchor>`. A path that starts inside another (a URL, a relative `../` path) is no citation.
 */
const SECTION_CITATION = /(?<![\w./@-])((?:[\w@][\w.@-]*\/)*[\w@][\w.@-]*\.mdx?)#([\w-]+)/gu;

/**
 * An inline code span, whose text is code and not a link.
 */
const CODE_SPAN = /`[^`]*`/gu;

/**
 * A Markdown link, read as its text.
 */
const LINK = /!?\[([^\]]*)\]\([^)]*\)/gu;

/**
 * An HTML tag inside a heading.
 */
const TAG = /<[^>]+>/gu;

/**
 * The characters GitHub drops from a heading's text when it makes the anchor: everything but letters, marks,
 * numbers, connector punctuation, spaces and hyphens.
 */
const DROPPED = /[^\p{L}\p{M}\p{N}\p{Pc} -]/gu;

/**
 * The lines of a document outside its code blocks, each with its number from 1.
 */
interface ProseLine {
  readonly line: number;
  readonly text: string;
}

/**
 * Where the reading of a document stands after a line: inside a code block or not, and the prose lines so far.
 */
interface Reading {
  readonly inFence: boolean;
  readonly prose: readonly ProseLine[];
}

/**
 * Reads one line of a document: a fence opens or closes a code block, and a line outside one is prose.
 */
const readLine = (reading: Reading, prose: ProseLine): Reading => {
  if (FENCE.test(prose.text)) {
    return {
      ...reading,
      inFence: !reading.inFence,
    };
  }

  if (reading.inFence) {
    return reading;
  }

  return {
    ...reading,
    prose: Array.append(reading.prose, prose),
  };
};

/**
 * The lines of a document outside its code blocks.
 */
const proseLines = (text: string): readonly ProseLine[] => {
  const start: Reading = {
    inFence: false,
    prose: [],
  };

  return Array.reduce(String.split(text, '\n'), start, (reading, line, index) => {
    return readLine(reading, {
      line: index + 1,
      text: line,
    });
  }).prose;
};

/**
 * The anchor GitHub gives a heading's text, before a repeated one is numbered.
 */
const slug = (heading: string): string => {
  return pipe(heading, String.replaceAll(LINK, '$1'), String.replaceAll(TAG, ''), String.toLowerCase, String.trim, String.replaceAll(DROPPED, ''), String.replaceAll(' ', '-'));
};

/**
 * The anchors of the headings so far, and how often each anchor came before.
 */
interface Slugs {
  readonly anchors: readonly string[];
  readonly seen: HashMap.HashMap<string, number>;
}

/**
 * Adds a heading's anchor, numbered `-1`, `-2` and on when an earlier heading has the same one.
 */
const addSlug = (slugs: Slugs, anchor: string): Slugs => {
  const count = Option.getOrElse(HashMap.get(slugs.seen, anchor), Function.constant(0));

  return {
    anchors: Array.append(slugs.anchors, count === 0 ? anchor : `${anchor}-${count}`),
    seen: HashMap.set(slugs.seen, anchor, count + 1),
  };
};

/**
 * The GitHub anchors of the headings among some prose lines, numbered where repeated.
 */
const headingAnchors = (prose: readonly ProseLine[]): readonly string[] => {
  const start: Slugs = {
    anchors: [],
    seen: HashMap.empty(),
  };

  const slugs = Array.flatMap(prose, ({ text: line }) => {
    return pipe(
      line,
      String.match(HEADING),
      Option.flatMap((match) => {
        return Option.fromUndefinedOr(match[1]);
      }),
      Option.map(slug),
      Option.toArray,
    );
  });

  return Array.reduce(slugs, start, addSlug).anchors;
};

/**
 * The explicit `<a id>` and `<a name>` anchors among some prose lines.
 */
const explicitAnchors = (prose: readonly ProseLine[]): readonly string[] => {
  return Array.flatMap(prose, ({ text: line }) => {
    return pipe(
      line,
      String.matchAll(EXPLICIT_ANCHOR),
      Array.fromIterable,
      Array.flatMap((match) => {
        return Option.toArray(Option.fromUndefinedOr(match[1]));
      }),
    );
  });
};

/**
 * The anchors a document has: the GitHub anchor of each heading outside its code blocks, numbered where repeated, and
 * each explicit `<a id>` or `<a name>`.
 */
export const sectionAnchors = (text: string): readonly string[] => {
  const prose = proseLines(text);

  return Array.appendAll(headingAnchors(prose), explicitAnchors(prose));
};

/**
 * The references a pattern finds in some lines: its first group the target, its second the anchor.
 */
const references = (lines: readonly ProseLine[], pattern: RegExp): readonly SectionReference[] => {
  return Array.flatMap(lines, ({ line, text }) => {
    return pipe(
      text,
      String.matchAll(pattern),
      Array.fromIterable,
      Array.flatMap((match) => {
        return Option.toArray(
          Option.all({
            anchor: Option.fromUndefinedOr(match[2]),
            line: Option.some(line),
            target: Option.fromUndefinedOr(match[1]),
          }),
        );
      }),
    );
  });
};

/**
 * Whether a path names a Markdown or MDX file.
 */
const isMarkdownPath = (target: string): boolean => {
  return /\.mdx?$/u.test(target);
};

/**
 * Whether a link's target is a site (it has a scheme) or a page route (it starts at `/`).
 */
const isSiteOrRoute = (target: string): boolean => {
  return /^(?:[a-z]+:|\/)/u.test(target);
};

/**
 * Whether a link's target is a document of the repository (or the document itself), not a site or a page route.
 */
const isDocumentTarget = ({ target }: SectionReference): boolean => {
  if (String.isEmpty(target)) {
    return true;
  }

  return pipe(isMarkdownPath, Predicate.and(Predicate.not(isSiteOrRoute)))(target);
};

/**
 * The links of a document that name a section of a Markdown or MDX document, or of the document itself: links in
 * code blocks and code spans are code, and links to a site or a page route are left out.
 */
export const sectionLinks = (text: string): readonly SectionReference[] => {
  const lines = Array.map(proseLines(text), (prose) => {
    return {
      ...prose,
      text: String.replace(prose.text, CODE_SPAN, ''),
    };
  });

  return Array.filter(references(lines, SECTION_LINK), isDocumentTarget);
};

/**
 * The citations of a section in a file that is no document: each `<path>#<anchor>` whose path, written from the
 * repository root, names a Markdown or MDX document.
 */
export const sectionCitations = (text: string): readonly SectionReference[] => {
  return references(
    Array.map(String.split(text, '\n'), (line, index) => {
      return {
        line: index + 1,
        text: line,
      };
    }),
    SECTION_CITATION,
  );
};

/**
 * Follows one segment of a relative path from a folder: `..` goes up, `.` and an empty segment stay.
 */
const followSegment = (segments: readonly string[], segment: string): readonly string[] => {
  return Match.value(segment).pipe(
    Match.when('..', () => {
      return Array.dropRight(segments, 1);
    }),
    Match.whenOr('.', '', Function.constant(segments)),
    Match.orElse(() => {
      return Array.append(segments, segment);
    }),
  );
};

/**
 * The repository path a link of a document names: its target read against the document's folder, the document
 * itself for an empty target.
 */
export const linkedDocument = (from: string, target: string): string => {
  if (String.isEmpty(target)) {
    return from;
  }

  const folder = Array.dropRight(String.split(from, '/'), 1);

  return pipe(target, String.split('/'), Array.reduce(folder, followSegment), Array.join('/'));
};
