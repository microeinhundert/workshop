import { Array, Function, Option, pipe, String } from 'effect';

import { afterGroup, afterStatement } from '#src/features/comments/model/declaration-head.ts';
import { namesOf } from '#src/features/comments/model/declaration-parts.ts';
import type { Reading, Scope, Statement, Walk } from '#src/features/comments/model/declaration.ts';
import { piecesOf } from '#src/features/comments/model/list-pieces.ts';
import { type SourceText, tokenAt } from '#src/features/comments/model/source-text.ts';
import { foundAt, memberScope } from '#src/features/comments/model/statement-reading.ts';

/**
 * The enumerators between the braces of an enum.
 */
const enumerators = (source: SourceText, open: number, scope: Scope): Statement => {
  const next = afterGroup(source, open);

  const found = Array.flatMap(piecesOf(source, open + 1, next - 1), (piece) => {
    const place = {
      first: tokenAt(source, Array.headNonEmpty(piece)),
      last: tokenAt(source, Array.lastNonEmpty(piece)),
      scope,
    };

    return pipe(
      Array.findFirst(piece, (part) => {
        return tokenAt(source, part).kind === 'word';
      }),
      Option.map((part) => {
        return foundAt(place, tokenAt(source, part).text);
      }),
      Option.toArray,
    );
  });

  return {
    bodies: [],
    found,
    next,
    unread: [],
  };
};

/**
 * What stands between the braces of a type: its enumerators, or its members.
 */
const membersOf = ({ readBlock, source }: Walk, { first, head }: Reading, scope: Scope): Statement => {
  if (Array.contains(namesOf(head), 'enum')) {
    return enumerators(source, head.end, scope);
  }

  return readBlock({
    from: head.end + 1,
    line: first.line,
    scope,
    to: afterGroup(source, head.end) - 1,
  });
};

/**
 * The index after a type whose braces end before an index: past the `;` of a C++ or HLSL type, and past a variable
 * declared with it.
 */
const afterType = (source: SourceText, index: number) => {
  const { kind, text } = tokenAt(source, index);

  if (text === ';' || (kind === 'word' && source.language === 'cpp')) {
    return afterStatement(source, index);
  }

  return index;
};

/**
 * The name of the variable declared with a type whose braces end before an index, empty where there is none.
 */
const variableAfter = (source: SourceText, index: number) => {
  const { kind, text } = tokenAt(source, index);

  if (kind !== 'word') {
    return '';
  }

  return text;
};

/**
 * A type with its members or enumerators. One without a name goes by the variable declared with it, or by its keyword.
 */
export const typeStatement = (walk: Walk, reading: Reading, typeName: string): Statement => {
  const { source } = walk;
  const { first, head } = reading;
  const after = afterGroup(source, head.end);

  const name = pipe([typeName, variableAfter(source, after), ...namesOf(head)], Array.findFirst(String.isNonEmpty), Option.getOrElse(Function.constant('')));

  const { bodies, found, unread } = membersOf(
    walk,
    reading,
    memberScope({
      name,
      start: first.start,
    }),
  );

  return {
    bodies,
    found: [foundAt(reading, name), ...found],
    next: afterType(source, after),
    unread,
  };
};
