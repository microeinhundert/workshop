import { Array, Number, Option, Tuple } from 'effect';

import { afterGroup, afterStatement, type Head } from '#src/features/comments/model/declaration-head.ts';
import type { DeclarationPlace, Found, OwnerType, Scope, Statement, TextRange } from '#src/features/comments/model/declaration.ts';
import { type SourceText, tokenAt } from '#src/features/sources/model/source-text.ts';

/**
 * The scope of a file's own statements.
 */
export const FILE_SCOPE: Scope = {
  isOwn: false,
  owner: Option.none(),
  path: '',
};

/**
 * The scope of the code inside a function's body.
 */
export const BODY_SCOPE: Scope = {
  isOwn: true,
  owner: Option.none(),
  path: '(body)',
};

/**
 * The scope of the members of a type.
 */
export const memberScope = (owner: OwnerType): Scope => {
  return {
    isOwn: true,
    owner: Option.some(owner),
    path: owner.name,
  };
};

/**
 * A statement that declares nothing a doc comment belongs to.
 */
export const undeclaring = (next: number): Statement => {
  return {
    bodies: [],
    found: [],
    next,
    unread: [],
  };
};

/**
 * A declaration found where a reading stands.
 */
export const foundAt = ({ first, last, scope }: DeclarationPlace, name: string, signature: Found['signature'] = Option.none()): Found => {
  return {
    first,
    last,
    name,
    owner: scope.owner,
    signature,
  };
};

/**
 * Whether a head ends in a block in braces.
 */
export const opensBlock = (source: SourceText, { end }: Head) => {
  return tokenAt(source, end).text === '{';
};

/**
 * The index after a statement whose head is read: past its block, or past its `;`.
 */
export const afterHead = (source: SourceText, head: Head) => {
  if (opensBlock(source, head)) {
    return afterGroup(source, head.end);
  }

  return afterStatement(source, head.end);
};

/**
 * The stretch of the text from the token at an index to the end of the one before another.
 */
export const rangeOf = (source: SourceText, from: number, to: number): TextRange => {
  return {
    end: tokenAt(source, to - 1).end,
    start: tokenAt(source, from).start,
  };
};

/**
 * Reads the statements between two indexes with a reader of one, which gets at least one token further each time.
 */
export const readBetween = (from: number, to: number, read: (index: number) => Statement): Statement => {
  const statements = Array.unfold(from, (index) => {
    if (index >= to) {
      return Option.none();
    }

    const statement = read(index);

    return Option.some(Tuple.make(statement, Number.max(statement.next, index + 1)));
  });

  return {
    bodies: Array.flatMap(statements, ({ bodies }) => {
      return bodies;
    }),
    found: Array.flatMap(statements, ({ found }) => {
      return found;
    }),
    next: to,
    unread: Array.flatMap(statements, ({ unread }) => {
      return unread;
    }),
  };
};
