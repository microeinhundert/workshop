import { Array, Option, pipe, String } from 'effect';

import { type CommentBlock, commentBlocks } from '#src/features/comments/model/comment-block.ts';
import type { Declaration, Outline } from '#src/features/comments/model/declaration.ts';
import { outlineOf } from '#src/features/comments/model/source-declarations.ts';
import type { SourceText } from '#src/features/comments/model/source-text.ts';

/**
 * A declaration with the comment that documents it, in whichever form.
 */
export interface DocumentedDeclaration {
  readonly declaration: Declaration;
  readonly doc: Option.Option<CommentBlock>;
}

/**
 * A file with its comments, and its declarations with the comment of each.
 */
export interface CommentedSource {
  readonly blocks: readonly CommentBlock[];
  readonly bodies: Outline['bodies'];
  readonly declarations: readonly DocumentedDeclaration[];
  readonly source: SourceText;
  readonly unread: Outline['unread'];
}

/**
 * An empty line.
 */
const EMPTY_LINE = /\n[\t ]*\r?\n/u;

/**
 * The comment that documents a declaration: the last one between it and the code before it, directives to a tool aside,
 * with no empty line below it. A comment beside the code before it, or one that stands apart, documents nothing.
 */
const docOf = ({ text }: SourceText, prose: readonly CommentBlock[], { first }: Declaration): Option.Option<CommentBlock> => {
  return pipe(
    Array.head(first.leading),
    Option.flatMap(({ start }) => {
      return Array.findLast(prose, (block) => {
        return block.start >= start && block.end <= first.start;
      });
    }),
    Option.filter((block) => {
      return block.isAlone && !EMPTY_LINE.test(String.slice(text, block.end, first.start));
    }),
  );
};

/**
 * Reads the comments and the declarations of a file and puts them together.
 */
export const commentedSource = (source: SourceText): CommentedSource => {
  const blocks = commentBlocks(source);
  const { bodies, declarations, unread } = outlineOf(source);

  const prose = Array.filter(blocks, ({ form }) => {
    return form !== 'directive';
  });

  return {
    blocks,
    bodies,
    declarations: Array.map(declarations, (declaration) => {
      return {
        declaration,
        doc: docOf(source, prose, declaration),
      };
    }),
    source,
    unread,
  };
};
