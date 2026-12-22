import { Array, Option, pipe, Result, String } from 'effect';

import { commentBlocks } from '#src/features/comments/model/comment-block.ts';
import type { CommentFinding } from '#src/features/comments/model/comment-finding.ts';
import type { SourceText } from '#src/features/comments/model/source-text.ts';

/**
 * The path of a Markdown document, from the start of a word: no address of a site, no pattern and no name in brackets.
 */
const DOCUMENT_PATH = /(?<![\w./@:>*-])(?:[\w@.-]+\/)*[\w@.-]*\w\.mdx?\b/gu;

/**
 * A document that a comment names, and the line it names it on.
 */
interface NamedDocument {
  readonly line: number;
  readonly path: string;
}

/**
 * Whether what stands before a path is its first half, which a line break has cut it from at a slash: the whole is
 * reported as broken.
 */
const isSecondHalf = (before: string) => {
  return pipe(before, String.trimEnd, String.endsWith('/')) && /\s$/u.test(before);
};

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
      Array.filterMap(({ 0: path, index = 0 }) => {
        const before = String.slice(said, 0, index);

        if (isSecondHalf(before)) {
          return Result.failVoid;
        }

        return Result.succeed({
          line: line + Array.length(String.split(before, '\n')) - 1,
          path,
        });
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
