import { Array, Function, Option, pipe } from 'effect';

import { afterGroup, afterStatement, parametersOf } from '#src/features/comments/model/declaration-head.ts';
import { type DeclaredName, namesOf } from '#src/features/comments/model/declaration-parts.ts';
import type { Found, Reading, Statement, Walk } from '#src/features/comments/model/declaration.ts';
import { piecesOf } from '#src/features/comments/model/list-pieces.ts';
import { localsBetween, variableFound } from '#src/features/comments/model/local-declarations.ts';
import { foundAt, opensBlock, rangeOf } from '#src/features/comments/model/statement-reading.ts';
import { type SourceText, tokenAt } from '#src/features/sources/model/source-text.ts';

/**
 * The words that keep a function of a named namespace to its file, or give it its body in every file that includes
 * it: such a definition is no definition of what a header declares. One for another language (`extern "C"`) is
 * taken for none either, though a header may declare it: most stand in no header, and one file cannot tell.
 */
const OWN_FUNCTION_WORDS = ['consteval', 'constexpr', 'extern', 'inline', 'static', 'template'];

/**
 * What tells a function outside a type from another: its scope, its name and how many parameters it takes.
 */
const signatureOf = (source: SourceText, { head, scope }: Reading, name: string): Found['signature'] => {
  if (Option.isSome(scope.owner)) {
    return Option.none();
  }

  return Option.map(parametersOf(head), ({ index, next }) => {
    return {
      hasBody: opensBlock(source, head),
      key: `${scope.path}::${name}/${Array.length(piecesOf(source, index + 1, next - 1))}`,
    };
  });
};

/**
 * Whether a function's body is the definition of what a header declares: one
 * of a `.cpp` in a named namespace, or in none, that is not kept to the file.
 */
const definesHeader = (source: SourceText, { first, head, scope }: Reading) => {
  if (!source.isImplementation || scope.isOwn || !opensBlock(source, head)) {
    return false;
  }

  return Array.isReadonlyArrayEmpty(Array.intersection([first.text, ...namesOf(head)], OWN_FUNCTION_WORDS));
};

/**
 * The function a reading declares as a declaration found, none where it defines one
 * declared elsewhere: a name qualified by its type or namespace, or a header's.
 */
const functionFound = (source: SourceText, reading: Reading, { isDefinition, name }: DeclaredName): readonly Found[] => {
  if (isDefinition || definesHeader(source, reading)) {
    return [];
  }

  return [foundAt(reading, name, signatureOf(source, reading, name))];
};

/**
 * A function with the types and named functions of its body, or
 * a variable with constructor arguments, which reads the same.
 */
export const functionStatement = (walk: Walk, reading: Reading, declared: DeclaredName): Statement => {
  const { source } = walk;
  const { end } = reading.head;
  const next = opensBlock(source, reading.head) ? afterGroup(source, end) : afterStatement(source, end);

  const from = pipe(
    parametersOf(reading.head),
    Option.match({
      onNone: () => {
        return end;
      },
      onSome: ({ index }) => {
        return index;
      },
    }),
  );

  const locals = localsBetween(walk, from + 1, next - 1);

  return {
    bodies: [rangeOf(source, from, next)],
    found: [...functionFound(source, reading, declared), ...locals.found],
    next,
    unread: locals.unread,
  };
};

/**
 * The names after the first of a declaration of several (`float Left, Right;`), each from its own first token on.
 */
const furtherNames = (source: SourceText, { head, scope }: Reading, next: number): readonly Found[] => {
  const from = Option.match(Array.head(head.parts), {
    onNone: Function.constant(next),
    onSome: ({ index }) => {
      return index;
    },
  });

  return Array.flatMap(Array.drop(piecesOf(source, from, next - 1), 1), (piece) => {
    return pipe(
      Array.map(piece, (index) => {
        return tokenAt(source, index);
      }),
      Array.findFirst(({ kind, text }) => {
        return kind === 'word' && text !== 'const';
      }),
      Option.map((last) => {
        const place = {
          first: tokenAt(source, Array.headNonEmpty(piece)),
          last,
          scope,
        };

        return foundAt(place, last.text);
      }),
      Option.toArray,
    );
  });
};

/**
 * Every variable of a declaration, none where it declares none or defines one declared elsewhere.
 */
const variablesFound = (source: SourceText, reading: Reading, next: number): readonly Found[] => {
  const first = variableFound(reading);

  if (Array.isReadonlyArrayEmpty(first)) {
    return [];
  }

  return [...first, ...furtherNames(source, reading, next)];
};

/**
 * A variable with its value, or several, a C# property with its accessors, or an alias of a type.
 */
export const variableStatement = (walk: Walk, reading: Reading): Statement => {
  const { source } = walk;
  const { end } = reading.head;
  const isProperty = source.language === 'csharp' && opensBlock(source, reading.head);
  const next = isProperty ? afterGroup(source, end) : afterStatement(source, end);

  const locals = localsBetween(walk, end + 1, next - 1);

  return {
    bodies: [rangeOf(source, end, next)],
    found: [...variablesFound(source, reading, next), ...locals.found],
    next,
    unread: locals.unread,
  };
};
