import { Array, HashMap, HashSet, Option, pipe, String, Tuple } from 'effect';

import type { CommentFinding } from '#src/features/comments/model/comment-finding.ts';
import type { CommentedSource, DocumentedDeclaration } from '#src/features/comments/model/commented-source.ts';

/**
 * A name in backticks in a comment, as a member (`StemRadius`) or a call of one (`Rise()`).
 */
const BACKTICKED_NAME = /`(?<name>[A-Za-z_]\w*)(?:\(\))?`/gu;

/**
 * The names a declaration's own comment spells in backticks.
 */
const namesInDoc = ({ doc }: DocumentedDeclaration): HashSet.HashSet<string> => {
  return pipe(
    doc,
    Option.map(({ texts }) => {
      return pipe(
        texts,
        Array.join('\n'),
        String.matchAll(BACKTICKED_NAME),
        Array.fromIterable,
        Array.flatMapNullishOr((match) => {
          return match.groups?.name;
        }),
        HashSet.fromIterable,
      );
    }),
    Option.getOrElse(HashSet.empty<string>),
  );
};

/**
 * The members that the comment of their own type names in backticks, each at the member, as
 * `house/member-doc-on-member` reports an interface's: a comment that explains a member is out of sight where the
 * member is used, and stays behind when it is renamed. A constructor goes by its type's name, which the type's comment
 * may spell.
 */
export const membersInTypeDocs = ({ declarations }: CommentedSource): readonly CommentFinding[] => {
  const named = HashMap.fromIterable(
    Array.map(declarations, (documented) => {
      return Tuple.make(documented.declaration.first.start, namesInDoc(documented));
    }),
  );

  return Array.flatMap(declarations, ({ declaration: { first, name, owner } }) => {
    return pipe(
      owner,
      Option.filter((type) => {
        return type.name !== name;
      }),
      Option.filter(({ start }) => {
        return Option.exists(HashMap.get(named, start), HashSet.has(name));
      }),
      Option.map((type): CommentFinding => {
        return {
          isFixable: false,
          line: first.line,
          message: `\`${name}\` is explained in the comment of \`${type.name}\`: say it in the doc comment of \`${name}\`, and keep the type's about the type as a whole.`,
          rule: 'member-doc',
        };
      }),
      Option.toArray,
    );
  });
};
