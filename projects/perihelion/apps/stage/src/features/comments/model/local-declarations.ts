import { Array, Option, pipe } from 'effect';

import { afterGroup, type Head, headAt } from '#src/features/comments/model/declaration-head.ts';
import { namesOf, typeNameOf, variableNameOf } from '#src/features/comments/model/declaration-parts.ts';
import type { Found, Reading, Statement, Walk } from '#src/features/comments/model/declaration.ts';
import { type SourceText, tokenAt, tokenBefore } from '#src/features/comments/model/source-text.ts';
import { BODY_SCOPE, foundAt, opensBlock, readBetween, undeclaring } from '#src/features/comments/model/statement-reading.ts';
import { typeStatement } from '#src/features/comments/model/type-statement.ts';

/**
 * Whether a variable whose value starts at an index holds a function: a lambda that is not called on the spot.
 */
const isLambda = (source: SourceText, index: number) => {
  if (tokenAt(source, index).text !== '[') {
    return false;
  }

  const head = headAt(source, afterGroup(source, index));

  return opensBlock(source, head) && tokenAt(source, afterGroup(source, head.end)).text === ';';
};

/**
 * Whether a head names a type anew: `using X = …`.
 */
const isAlias = (head: Head) => {
  return Option.contains(Array.head(namesOf(head)), 'using');
};

/**
 * The variable a head declares as a declaration found, none where it declares none or defines one declared elsewhere.
 */
export const variableFound = (reading: Reading): readonly Found[] => {
  return pipe(
    variableNameOf(reading.head),
    Option.filter(({ isDefinition }) => {
      return !isDefinition;
    }),
    Option.map(({ name }) => {
      return foundAt(reading, name);
    }),
    Option.toArray,
  );
};

/**
 * What the local statement at an index declares that needs a doc comment: a type, an alias or a named function. Any
 * other is passed over by one token, so the statements inside it are read in turn.
 */
const localAt = (walk: Walk, index: number): Statement => {
  const { source } = walk;

  const head = headAt(source, index);

  const reading: Reading = {
    first: tokenAt(source, index),
    head,
    last: tokenBefore(source, head.end),
    scope: BODY_SCOPE,
  };

  const typeName = typeNameOf(head);

  if (Option.isSome(typeName) && opensBlock(source, head)) {
    return typeStatement(walk, reading, typeName.value);
  }

  if (tokenAt(source, head.end).text !== '=' || !(isAlias(head) || isLambda(source, head.end + 1))) {
    return undeclaring(index + 1);
  }

  return {
    ...undeclaring(index + 1),
    found: variableFound(reading),
  };
};

/**
 * The declarations inside the code to run between two indexes: the types declared in it, with their members, and the
 * functions held in a named variable (`const auto IsLit = [&Look](const int32 Step) { … };`).
 */
export const localsBetween = (walk: Walk, from: number, to: number): Statement => {
  return readBetween(from, to, (index) => {
    if (index !== from && !Array.contains([';', '{', '}'], tokenAt(walk.source, index - 1).text)) {
      return undeclaring(index + 1);
    }

    return localAt(walk, index);
  });
};
