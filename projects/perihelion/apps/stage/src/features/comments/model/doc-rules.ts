import { LookupTable } from '@microeinhundert/effect-kit';
import { COMMENT_WIDTH } from '@microeinhundert/oxlint-config/comment-wrap';
import { Array, HashMap, Option, pipe, Result, Tuple } from 'effect';

import { type CommentBlock, type CommentForm, isSaying, linesOf } from '#src/features/comments/model/comment-block.ts';
import type { CommentFinding } from '#src/features/comments/model/comment-finding.ts';
import type { CommentedSource } from '#src/features/comments/model/commented-source.ts';
import { canBeDoc, canBeWrapped, isLaidOut, wideLines } from '#src/features/comments/model/doc-layout.ts';
import { fileDescription } from '#src/features/comments/model/file-description.ts';

/**
 * Whether a comment says something.
 */
const says = ({ texts }: CommentBlock) => {
  return Array.some(texts, isSaying);
};

/**
 * The declarations without a doc comment, in any form, that says something.
 */
export const missingDocs = ({ declarations }: CommentedSource): readonly CommentFinding[] => {
  return Array.filterMap(declarations, ({ declaration, doc }) => {
    if (Option.exists(doc, says)) {
      return Result.failVoid;
    }

    const { first, last, name } = declaration;

    return Result.succeed<CommentFinding>({
      fixable: Option.none(),
      line: first.line,
      lines: Array.range(first.line, last.line),
      message: `\`${name}\` has no doc comment: say what it is or does in a block above it, \`/**\`, \` * …\`, \` */\`.`,
      rule: 'missing-doc',
    });
  });
};

/**
 * How each form of a comment that is no doc comment opens, as a finding names it.
 */
const FORM_NAMES = LookupTable.make<CommentForm, string>({
  block: '/* … */',
  directive: '//',
  doc: '/** … */',
  slashes: '//',
  tripleSlashes: '///',
});

/**
 * A doc comment that is not in the block form, and what is wrong with it.
 */
interface Misformed {
  readonly block: CommentBlock;
  readonly message: string;
}

/**
 * The form a doc comment takes, as a finding asks for it.
 */
const BLOCK_FORM = 'write a block, `/**`, ` * …` and ` */` on lines of their own.';

/**
 * What is wrong with the form of a comment that documents something: a declaration by its name, or the file.
 */
const wrongForm = (form: CommentForm, documented: string) => {
  return `${documented} in \`${FORM_NAMES.get(form)}\`: ${BLOCK_FORM}`;
};

/**
 * What is wrong with a doc comment that is no block as it should be, whether or not it documents a declaration: it
 * shares its lines with code, its opener, stars or closer are out of place, or it is in slashes.
 */
const layoutFault = (block: CommentBlock): Option.Option<string> => {
  if (!Array.contains(['doc', 'tripleSlashes'], block.form) || !says(block) || isLaidOut(block)) {
    return Option.none();
  }

  if (!block.isAlone) {
    return Option.some('a doc comment beside the code: write it above what it documents, as a block.');
  }

  if (block.form !== 'doc') {
    return Option.some(wrongForm(block.form, 'a doc comment is written'));
  }

  return Option.some(`a doc comment on one line, or beside its opener or closer: ${BLOCK_FORM}`);
};

/**
 * The names of the declarations that a comment in another form than the block documents, by the comment's offset.
 */
const documentedNames = ({ declarations }: CommentedSource): HashMap.HashMap<number, string> => {
  return HashMap.fromIterable(
    Array.flatMap(declarations, ({ declaration, doc }) => {
      return pipe(
        doc,
        Option.filter(({ form }) => {
          return form !== 'doc';
        }),
        Option.map(({ start }) => {
          return Tuple.make(start, declaration.name);
        }),
        Option.toArray,
      );
    }),
  );
};

/**
 * What is wrong with the form of a comment that documents a declaration, describes the file or is written as a doc
 * comment; none for any other.
 */
const formFault = (commented: CommentedSource) => {
  const names = documentedNames(commented);
  const description = fileDescription(commented);

  return (block: CommentBlock): Option.Option<string> => {
    if (Option.contains(description, block)) {
      return Option.some(wrongForm(block.form, 'the file is described'));
    }

    return pipe(
      HashMap.get(names, block.start),
      Option.map((name) => {
        return wrongForm(block.form, `\`${name}\` is documented`);
      }),
      Option.orElse(() => {
        return layoutFault(block);
      }),
    );
  };
};

/**
 * The comments that document something in another form than the block.
 */
export const misformedDocs = (commented: CommentedSource): readonly Misformed[] => {
  const faultOf = formFault(commented);

  return Array.flatMap(commented.blocks, (block) => {
    return pipe(
      faultOf(block),
      Option.map((message) => {
        return {
          block,
          message,
        };
      }),
      Option.toArray,
    );
  });
};

/**
 * The findings of the comments that document something in another form than the block.
 */
export const docForms = (commented: CommentedSource): readonly CommentFinding[] => {
  return Array.map(misformedDocs(commented), ({ block, message }) => {
    return {
      fixable: Option.liftPredicate(linesOf(block), () => {
        return canBeDoc(block);
      }),
      line: block.line,
      lines: [block.line],
      message,
      rule: 'doc-form',
    };
  });
};

/**
 * The comments with a line past the width that a break could shorten, each once, at its first such line.
 */
export const wideComments = ({ blocks }: CommentedSource): readonly CommentFinding[] => {
  return Array.flatMap(blocks, (block) => {
    const lines = wideLines(block);

    return pipe(
      Array.head(lines),
      Option.map((line): CommentFinding => {
        return {
          fixable: Option.liftPredicate(linesOf(block), () => {
            return canBeWrapped(block);
          }),
          line,
          lines,
          message: `the comment is wider than ${COMMENT_WIDTH} columns, an indenting tab as 4: wrap it.`,
          rule: 'comment-width',
        };
      }),
      Option.toArray,
    );
  });
};
