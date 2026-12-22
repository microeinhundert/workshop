import { Array, Number, Option, pipe } from 'effect';

import { afterGroup } from '#src/features/comments/model/declaration-head.ts';
import { macroName } from '#src/features/comments/model/declaration-macros.ts';
import type { DeclarationPlace, Found, Statement, Walk } from '#src/features/comments/model/declaration.ts';
import { localsBetween } from '#src/features/comments/model/local-declarations.ts';
import { type SourceText, tokenAt } from '#src/features/comments/model/source-text.ts';
import { foundAt, memberScope, rangeOf } from '#src/features/comments/model/statement-reading.ts';

/**
 * The index of the macro that closes the specification a macro at an index opens, or the end of the code.
 */
const specificationEnd = ({ code }: SourceText, index: number) => {
  return pipe(
    Array.drop(code, index),
    Array.findFirstIndex(({ text }) => {
      return text === 'END_DEFINE_SPEC';
    }),
    Option.match({
      onNone: () => {
        return Array.length(code);
      },
      onSome: Number.sum(index),
    }),
  );
};

/**
 * A specification declared between its macros, whose helpers and fixtures are its members.
 */
const specificationStatement = ({ readBlock, source }: Walk, specification: Found, index: number): Statement => {
  const end = specificationEnd(source, index);

  const scope = memberScope({
    name: specification.name,
    start: specification.first.start,
  });

  const { bodies, found, unread } = readBlock({
    from: afterGroup(source, index + 1),
    line: specification.first.line,
    scope,
    to: end,
  });

  return {
    bodies,
    found: [specification, ...found],
    next: afterGroup(source, end + 1),
    unread,
  };
};

/**
 * The index after a macro's arguments that end before an index: past the body that follows them, where one does.
 */
const afterMacro = (source: SourceText, index: number) => {
  if (tokenAt(source, index).text !== '{') {
    return index;
  }

  return afterGroup(source, index);
};

/**
 * What a macro called as a statement declares: a specification with the members up to its closing macro, a name with
 * the body after the macro where one follows, or nothing.
 */
export const macroStatement = (walk: Walk, place: DeclarationPlace, index: number): Statement => {
  const { source } = walk;

  const named = Option.map(macroName(source, index), (name) => {
    return foundAt(place, name);
  });

  if (Option.isSome(named) && tokenAt(source, index).text === 'BEGIN_DEFINE_SPEC') {
    return specificationStatement(walk, named.value, index);
  }

  const next = afterMacro(source, afterGroup(source, index + 1));
  const locals = localsBetween(walk, index + 2, next - 1);

  return {
    bodies: [rangeOf(source, index, next)],
    found: [...Option.toArray(named), ...locals.found],
    next,
    unread: locals.unread,
  };
};
