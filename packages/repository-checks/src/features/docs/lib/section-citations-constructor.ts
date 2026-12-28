import { checkConstructor, NoOptionsSchema, type TextFile } from '@microeinhundert/workspace-checks';
import { Array, Effect, HashMap, HashSet, Option, pipe, String, Tuple } from 'effect';

import { hasHeading, linkedDocument, type QuotedSection, quotedSections, sectionAnchors, sectionCitations, sectionLinks, type SectionReference } from '#src/features/docs/lib/section-citations.ts';
import { isDocument, ownDocuments } from '#src/shared/lib/own-documents.ts';
import { pathsFromAbove } from '#src/shared/lib/paths-from-above.ts';

/**
 * How to repair a citation whose section is gone.
 */
const FIX = 'Cite a section by its anchor, the GitHub slug of its heading (lower case, punctuation removed, spaces as hyphens): `<path from the repository root>#<anchor>` in code, a Markdown link in a document. After renaming a heading, update what cites it.';

/**
 * A violation of the Check, without its entry.
 */
interface Finding {
  readonly fix: string;
  readonly message: string;
  readonly subject: string;
}

/**
 * The text of a file the Check reads, by its path.
 */
type Texts = HashMap.HashMap<string, string>;

/**
 * One reference, its document resolved, with the words the Check reports it in.
 */
interface Resolved {
  readonly document: string;
  readonly from: string;
  /**
   * The end of the message when there is no such document.
   */
  readonly missing: string;
  readonly reference: SectionReference;
  readonly verb: string;
}

/**
 * The finding for a reference whose document lacks the section, or whose document does not exist.
 */
const finding = (texts: Texts, resolved: Resolved): readonly Finding[] => {
  const { document, from, reference, verb } = resolved;
  const head = `Line ${reference.line} of ${from} ${verb} \`${document}#${reference.anchor}\``;

  return pipe(
    HashMap.get(texts, document),
    Option.match({
      onNone: () => {
        return Option.some(resolved.missing);
      },
      onSome: (text) => {
        if (Array.contains(sectionAnchors(text), reference.anchor)) {
          return Option.none<string>();
        }

        return Option.some('a section that document does not have.');
      },
    }),
    Option.map((tail) => {
      return {
        fix: FIX,
        message: `${head}, ${tail}`,
        subject: `${from}:${reference.line}`,
      };
    }),
    Option.toArray,
  );
};

/**
 * The findings for the section links of the repository's own documents. A link to a document that does not exist is
 * left to `broken-link`.
 */
const linkFindings = (texts: Texts, files: readonly TextFile[]): readonly Finding[] => {
  return Array.flatMap(ownDocuments(files), ({ path, text }) => {
    return Array.flatMap(sectionLinks(text), (reference) => {
      const document = linkedDocument(path, reference.target);

      if (!HashMap.has(texts, document)) {
        return [];
      }

      return finding(texts, {
        document,
        from: path,
        missing: '',
        reference,
        verb: 'links to',
      });
    });
  });
};

/**
 * The first segment of a path, the file or folder at the repository root it starts with.
 */
const firstSegment = (path: string): string => {
  return pipe(String.split(path, '/'), Array.headNonEmpty);
};

/**
 * The findings for the citations of a section in the files that are no documents. Only a path that starts with a
 * file or folder at the repository root is a citation; a path relative to another folder, as in a test fixture, is not.
 */
const citationFindings = (texts: Texts, context: CitationContext): readonly Finding[] => {
  const roots: HashSet.HashSet<string> = HashSet.fromIterable(Array.map(context.trackedPaths, firstSegment));

  /**
   * Whether a citation's path starts with a file or folder at the repository root.
   */
  const startsAtRoot = (citation: SectionReference): boolean => {
    return HashSet.has(roots, firstSegment(citation.target));
  };

  const code = Array.filter(context.files, ({ path }) => {
    return !isDocument(path);
  });

  return Array.flatMap(code, ({ path, text }) => {
    const citations: readonly SectionReference[] = Array.filter(sectionCitations(text), startsAtRoot);

    return Array.flatMap(citations, (reference) => {
      return finding(texts, {
        document: reference.target,
        from: path,
        missing: 'which is no document of the repository.',
        reference,
        verb: 'cites',
      });
    });
  });
};

/**
 * The document that a quoted section belongs to: the target of a link read against the document's folder, a path read
 * from the nearest folder above the document that leads to one with that heading. None where no document has it.
 */
const quotedDocument = (texts: Texts, from: string, quoted: QuotedSection): Option.Option<string> => {
  const candidates = quoted.isLink ? [linkedDocument(from, quoted.target)] : Array.reverse(pathsFromAbove(from, quoted.target));

  return Array.findFirst(candidates, (candidate) => {
    return Option.exists(HashMap.get(texts, candidate), (text) => {
      return hasHeading(text, quoted.section);
    });
  });
};

/**
 * The findings for the sections that the repository's own documents cite by their heading's text in quotes, which no
 * renaming of the heading fails. A quotation that is no heading of the document is one of its passages.
 */
const quotedFindings = (texts: Texts, files: readonly TextFile[]): readonly Finding[] => {
  return Array.flatMap(ownDocuments(files), ({ path, text }) => {
    return Array.flatMap(quotedSections(text), (quoted) => {
      return pipe(
        quotedDocument(texts, path, quoted),
        Option.map((document) => {
          return {
            fix: FIX,
            message: `Line ${quoted.line} of ${path} cites the section "${quoted.section}" of \`${document}\` by its heading's text.`,
            subject: `${path}:${quoted.line}`,
          };
        }),
        Option.toArray,
      );
    });
  });
};

/**
 * What the citation findings read of a Check's context.
 */
interface CitationContext {
  readonly files: readonly TextFile[];
  readonly trackedPaths: readonly string[];
}

/**
 * Builds the `section-citations` Check: every citation of a section of a document names one the document has. A
 * document cites a section with a Markdown link whose target ends in `#<anchor>`; a file that is no document (code, a
 * prompt, a workflow) with `<path from the repository root>#<anchor>`. The anchor is the GitHub slug of a heading of
 * the document, or an explicit `<a id>`. A document that cites a section by its heading's text in quotes, right after
 * the document or alone in parentheses, is reported too. It reports each citation by the citing file's path and the
 * line number.
 */
export const SECTION_CITATIONS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        const texts: Texts = HashMap.fromIterable(
          Array.map(context.files, ({ path, text }) => {
            return Tuple.make(path, text);
          }),
        );

        return Effect.succeed([...linkFindings(texts, context.files), ...quotedFindings(texts, context.files), ...citationFindings(texts, context)]);
      },
    };
  },
  name: 'section-citations',
  options: NoOptionsSchema,
});
