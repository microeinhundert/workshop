import { Array, HashMap, Option, pipe, String, Tuple } from 'effect';

import type { CommentFinding } from '#src/features/comments/model/comment-finding.ts';
import type { CommentedSource, DocumentedDeclaration } from '#src/features/comments/model/commented-source.ts';
import type { Declaration } from '#src/features/comments/model/declaration.ts';

/**
 * A name in backticks in a comment, as a member (`StemRadius`) or a call of one (`Rise()`).
 */
const BACKTICKED_NAME = /`([A-Za-z_]\w*)(?:\(\))?`/gu;

/**
 * The names a declaration's own comment spells in backticks, each with a line it stands on.
 */
const namesInDoc = ({ doc }: DocumentedDeclaration): HashMap.HashMap<string, number> => {
  return pipe(
    doc,
    Option.map(({ line, texts }) => {
      return Array.flatMap(texts, (text, offset) => {
        return pipe(
          text,
          String.matchAll(BACKTICKED_NAME),
          Array.fromIterable,
          Array.map((match) => {
            return Tuple.make(match[1] ?? '', line + offset);
          }),
        );
      });
    }),
    Option.getOrElse(Array.empty<readonly [string, number]>),
    HashMap.fromIterable,
  );
};

/**
 * The line of a type's comment that names a member of it, by the names each comment spells; none for a declaration that
 * is no member, or a constructor, which goes by its type's name.
 */
const namingLine = (named: HashMap.HashMap<number, HashMap.HashMap<string, number>>, { name, owner }: Declaration) => {
  return pipe(
    owner,
    Option.filter((type) => {
      return type.name !== name;
    }),
    Option.flatMap((type) => {
      return pipe(
        HashMap.get(named, type.start),
        Option.flatMap(HashMap.get(name)),
        Option.map((line) => {
          return Tuple.make(type.name, line);
        }),
      );
    }),
  );
};

/**
 * The members that the comment of their own type names in backticks, each at the member, as
 * `house/member-doc-on-member` reports an interface's: a comment that explains a member is out of sight where the
 * member is used, and stays behind when it is renamed.
 */
export const membersInTypeDocs = ({ declarations }: CommentedSource): readonly CommentFinding[] => {
  const named = HashMap.fromIterable(
    Array.map(declarations, (documented) => {
      return Tuple.make(documented.declaration.first.start, namesInDoc(documented));
    }),
  );

  return Array.flatMap(declarations, ({ declaration }) => {
    const { first, last, name } = declaration;

    return pipe(
      namingLine(named, declaration),
      Option.map(([type, line]): CommentFinding => {
        return {
          fixable: Option.none(),
          line: first.line,
          lines: [...Array.range(first.line, last.line), line],
          message: `\`${name}\` is explained in the comment of \`${type}\`: say it in the doc comment of \`${name}\`, and keep the type's about the type as a whole.`,
          rule: 'member-doc',
        };
      }),
      Option.toArray,
    );
  });
};
