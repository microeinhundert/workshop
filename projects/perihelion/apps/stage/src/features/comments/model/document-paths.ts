import { Array, Option, pipe, String } from 'effect';

import { commentBlocks } from '#src/features/comments/model/comment-block.ts';
import type { CommentFinding } from '#src/features/comments/model/comment-finding.ts';
import type { SourceText } from '#src/features/comments/model/source-text.ts';

/**
 * The path of a Markdown document, from the start of a word: no address of a site, no pattern and no name in brackets.
 * The second half of a path that a line break cuts in two is none either, since the whole is reported as broken.
 */
const DOCUMENT_PATH = /(?<![\w./@:>*-])(?<!\/\s+)(?:[\w@.-]+\/)*[\w@.-]*\w\.mdx?\b/gu;

/**
 * A document that a comment names, and the line it names it on.
 */
interface NamedDocument {
  readonly line: number;
  readonly path: string;
}

/**
 * The documents the comments of a file name by their path.
 */
export const namedDocuments = (source: SourceText): readonly NamedDocument[] => {
  return Array.flatMap(commentBlocks(source), ({ line, texts }) => {
    const said = Array.join(texts, '\n');

    return pipe(
      said,
      String.matchAll(DOCUMENT_PATH),
      Array.fromIterable,
      Array.map(({ 0: path, index = 0 }) => {
        const before = String.slice(said, 0, index);

        return {
          line: line + Array.length(String.split(before, '\n')) - 1,
          path,
        };
      }),
    );
  });
};

/**
 * What is wrong with the path of a document that the repository does not hold.
 */
export const missingDocument = ({ line, path }: NamedDocument): CommentFinding => {
  return {
    fixable: Option.none(),
    line,
    lines: [line],
    message: `\`${path}\` is no document of the repository: write its path from the repository root.`,
    rule: 'document-path',
  };
};
