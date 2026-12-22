import { Array, Function, Match, Option, pipe, Predicate, Result } from 'effect';

import { type Head, type HeadPart, parametersPosition } from '#src/features/comments/model/declaration-head.ts';

/**
 * The keywords that open a type of the three languages.
 */
const TYPE_WORDS = ['cbuffer', 'class', 'enum', 'interface', 'struct', 'tbuffer', 'union'];

/**
 * The words of a type's head that are not its name.
 */
const TYPE_MODIFIERS = /^(?:abstract|class|final|sealed|struct|\w+_API)$/u;

/**
 * Whether a part of a head is a name.
 */
const isName = ({ kind }: HeadPart) => {
  return kind === 'name';
};

/**
 * The names of a head, in their order.
 */
export const namesOf = ({ parts }: Head): readonly string[] => {
  return Array.filterMap(parts, (part) => {
    if (!isName(part)) {
      return Result.failVoid;
    }

    return Result.succeed(part.text);
  });
};

/**
 * A name in capitals, as a macro between a type's keyword and its name is written.
 */
const MACRO_NAME = /^[A-Z][A-Z\d_]+$/u;

/**
 * The names after a type's keyword that may be its own, up to its base class or its template arguments and without what
 * qualifies them: a macro is one only where nothing else is.
 */
const typeNames = (parts: readonly HeadPart[]): readonly string[] => {
  const names = pipe(
    parts,
    Array.takeWhile(({ text }) => {
      return text !== ':' && text !== '<';
    }),
    Array.filterMap((part, position) => {
      const isQualifier = Option.exists(Array.get(parts, position + 1), ({ text }) => {
        return text === '::';
      });

      if (!isName(part) || isQualifier || TYPE_MODIFIERS.test(part.text)) {
        return Result.failVoid;
      }

      return Result.succeed(part.text);
    }),
  );

  const unlikeMacros = Array.filter(names, (name) => {
    return !MACRO_NAME.test(name);
  });

  if (Array.isReadonlyArrayEmpty(unlikeMacros)) {
    return names;
  }

  return unlikeMacros;
};

/**
 * The name of the type a head opens or declares ahead, empty for one without a name; none where it does neither: a
 * function, or a variable of a type spelled with its keyword (`struct FShot Last;`), which gives a second name.
 */
export const typeNameOf = (head: Head): Option.Option<string> => {
  if (Option.isSome(parametersPosition(head))) {
    return Option.none();
  }

  return pipe(
    Array.findFirstIndex(head.parts, ({ text }) => {
      return Array.contains(TYPE_WORDS, text);
    }),
    Option.map((position) => {
      return typeNames(Array.drop(head.parts, position + 1));
    }),
    Option.filter((names) => {
      return !Predicate.isTupleOfAtLeast(names, 2);
    }),
    Option.map(Array.join('')),
  );
};

/**
 * A declared name, and whether it is qualified by the type or namespace that declares it, so the declaration defines
 * what another declares.
 */
export interface DeclaredName {
  readonly isDefinition: boolean;
  readonly name: string;
}

/**
 * The name at a position of a head, with the `~` of a destructor before it.
 */
const nameAt = ({ parts }: Head, position: number): Option.Option<DeclaredName> => {
  const isDestructor = Option.exists(Array.get(parts, position - 1), ({ text }) => {
    return text === '~';
  });

  const isDefinition = Option.exists(Array.get(parts, isDestructor ? position - 2 : position - 1), ({ text }) => {
    return text === '::';
  });

  return Option.map(Array.get(parts, position), ({ text }) => {
    return {
      isDefinition,
      name: isDestructor ? `~${text}` : text,
    };
  });
};

/**
 * The function (or the variable with constructor arguments) a head declares, none where it has no parameters.
 */
export const functionNameOf = (head: Head): Option.Option<DeclaredName> => {
  return Option.flatMap(parametersPosition(head), (position) => {
    return nameAt(head, position - 1);
  });
};

/**
 * Whether a part ends the name of a variable: the size of an array, a bit field's width, a semantic or the comma before
 * a second variable.
 */
const endsVariable = (parts: readonly HeadPart[]) => {
  return ({ text }: HeadPart, position: number) => {
    return Match.value(text).pipe(
      Match.whenOr(':', ',', Function.constTrue),
      Match.when('[', () => {
        return !Option.exists(Array.get(parts, position + 1), isName);
      }),
      Match.orElse(Function.constFalse),
    );
  };
};

/**
 * Whether a part reaches a member of what stands before it, so the head assigns to it and declares nothing.
 */
const isMemberAccess = ({ text }: HeadPart) => {
  return text === '.' || text === '->';
};

/**
 * The variable a head declares, none where it does not hold a type and a name.
 */
export const variableNameOf = (head: Head): Option.Option<DeclaredName> => {
  const end = Option.getOrElse(Array.findFirstIndex(head.parts, endsVariable(head.parts)), Function.constant(Array.length(head.parts)));
  const declarator = Array.take(head.parts, end);

  if (!Predicate.isTupleOfAtLeast(Array.filter(declarator, isName), 2)) {
    return Option.none();
  }

  return pipe(
    Array.findLastIndex(declarator, isName),
    Option.filter((position) => {
      return !Option.exists(Array.get(declarator, position - 1), isMemberAccess);
    }),
    Option.flatMap((position) => {
      return nameAt(head, position);
    }),
  );
};
