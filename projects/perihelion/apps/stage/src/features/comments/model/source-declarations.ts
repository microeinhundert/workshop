import { Array, Function, HashSet, Match, Number, Option, Order, pipe, Predicate, String, Tuple } from 'effect';

import { afterAngle, afterGroup, afterStatement, type Head, headAt } from '#src/features/comments/model/declaration-head.ts';
import { isAnnotation, isLoneMacro, isMacroCall } from '#src/features/comments/model/declaration-macros.ts';
import { functionNameOf, namesOf, typeNameOf } from '#src/features/comments/model/declaration-parts.ts';
import type { Found, Outline, Reading, Scope, Statement, Walk } from '#src/features/comments/model/declaration.ts';
import { functionStatement, variableStatement } from '#src/features/comments/model/function-statement.ts';
import { macroStatement } from '#src/features/comments/model/macro-statement.ts';
import { type SourceText, tokenAt, tokenBefore } from '#src/features/comments/model/source-text.ts';
import { FILE_SCOPE, foundAt, opensBlock, readBetween, undeclaring } from '#src/features/comments/model/statement-reading.ts';
import { typeStatement } from '#src/features/comments/model/type-statement.ts';

/**
 * The scope a namespace opens in another, or a language linkage (`extern "C"`), which opens no scope of names.
 */
const namespaceScope = (head: Head, outer: Scope): Scope => {
  const names = namesOf(head);
  const name = pipe(names, Array.difference(['extern', 'inline', 'namespace']), Array.join('::'));
  const isAnonymous = String.isEmpty(name) && Array.contains(names, 'namespace');

  return {
    isOwn: outer.isOwn || isAnonymous,
    owner: Option.none(),
    path: `${outer.path}::${name}`,
  };
};

/**
 * The statements between the braces of a namespace.
 */
const namespaceStatement = ({ readBlock, source }: Walk, { first, head, scope }: Reading): Statement => {
  const next = afterGroup(source, head.end);

  const statements = readBlock({
    from: head.end + 1,
    line: first.line,
    scope: namespaceScope(head, scope),
    to: next - 1,
  });

  return {
    ...statements,
    next,
  };
};

/**
 * The index after the macro, the attribute or the template parameters at an index, none where a declaration starts
 * there.
 */
const afterPrefix = (source: SourceText, index: number): Option.Option<number> => {
  if (isAnnotation(source, index)) {
    return Option.some(afterGroup(source, index + 1));
  }

  return Match.value(tokenAt(source, index).text).pipe(
    Match.when('[', () => {
      return Option.some(afterGroup(source, index));
    }),
    Match.when('template', () => {
      return afterAngle(source, index + 1);
    }),
    Match.orElse(Option.none<number>),
  );
};

/**
 * The index of the declaration proper: past the macros, attributes and template parameters before it.
 */
const declarationStart = (source: SourceText, from: number): number => {
  const passed = Array.unfold(from, (index) => {
    return Option.map(afterPrefix(source, index), (after) => {
      return Tuple.make(after, after);
    });
  });

  return Option.getOrElse(Array.last(passed), Function.constant(from));
};

/**
 * The words of the statements that declare nothing a doc comment belongs to: a friend, a use of names declared
 * elsewhere, a check at compile time and an instantiation of a template.
 */
const UNDECLARING_WORDS = ['friend', 'static_assert', 'template', 'using'];

/**
 * Whether a head opens a block that is no type and no function: a namespace, or a language linkage (`extern "C"`).
 */
const isNamespace = ({ parts }: Head) => {
  return Array.some(parts, ({ text }) => {
    return text === 'namespace' || String.startsWith(text, '"');
  });
};

/**
 * Whether a declaration is one a doc comment belongs to elsewhere, or nowhere. An alias, `using X = …`, is none of
 * these.
 */
const isUndeclaring = (source: SourceText, head: Head) => {
  return tokenAt(source, head.end).text !== '=' && Array.isReadonlyArrayNonEmpty(Array.intersection(namesOf(head), UNDECLARING_WORDS));
};

/**
 * The index after a statement whose head is read: past its block, or past its `;`.
 */
const afterHead = (source: SourceText, head: Head) => {
  if (opensBlock(source, head)) {
    return afterGroup(source, head.end);
  }

  return afterStatement(source, head.end);
};

/**
 * A declaration that is no namespace and no type with a body: a function, a variable, or a type declared ahead of its
 * definition, which carries the comment.
 */
const memberStatement = (walk: Walk, reading: Reading): Statement => {
  const { source } = walk;
  const { head } = reading;
  const isAhead = Option.isSome(typeNameOf(head)) && tokenAt(source, head.end).text === ';';

  if (isAhead || isUndeclaring(source, head)) {
    return undeclaring(afterHead(source, head));
  }

  return Option.match(functionNameOf(head), {
    onNone: () => {
      return variableStatement(walk, reading);
    },
    onSome: (name) => {
      return functionStatement(walk, reading, name);
    },
  });
};

/**
 * A declaration whose macros, attributes and template parameters are read.
 */
const declarationStatement = (walk: Walk, reading: Reading): Statement => {
  const { head } = reading;

  if (!opensBlock(walk.source, head)) {
    return memberStatement(walk, reading);
  }

  if (isNamespace(head)) {
    return namespaceStatement(walk, reading);
  }

  return Option.match(typeNameOf(head), {
    onNone: () => {
      return memberStatement(walk, reading);
    },
    onSome: (name) => {
      return typeStatement(walk, reading, name);
    },
  });
};

/**
 * The words that open a part of a class, with a colon after them.
 */
const ACCESS_WORDS = ['private', 'protected', 'public'];

/**
 * How many tokens at an index belong to no declaration: the access of the members below, a stray mark, or a macro
 * alone on its line; none where a declaration starts.
 */
const passedOver = (source: SourceText, index: number) => {
  const { kind, text } = tokenAt(source, index);

  if (Array.contains(ACCESS_WORDS, text) && tokenAt(source, index + 1).text === ':') {
    return 2;
  }

  if (isLoneMacro(source, index) || !(kind === 'word' || Array.contains(['::', '[', '~'], text))) {
    return 1;
  }

  return 0;
};

/**
 * The declaration that starts at an index of a scope, its macros and attributes included, read up to its body or value;
 * the arguments of a macro called as a statement are read whole.
 */
const readingAt = (source: SourceText, scope: Scope, index: number): Reading => {
  const start = declarationStart(source, index);
  const head = headAt(source, start);
  const end = isMacroCall(source, start) ? afterGroup(source, start + 1) : head.end;

  return {
    first: tokenAt(source, index),
    head,
    last: tokenBefore(source, end),
    scope,
  };
};

/**
 * Reads the statement at an index of a scope.
 */
const readStatement = (walk: Walk, scope: Scope, index: number): Statement => {
  const { source } = walk;
  const passed = passedOver(source, index);

  if (passed > 0) {
    return undeclaring(index + passed);
  }

  const start = declarationStart(source, index);
  const reading = readingAt(source, scope, index);

  if (isMacroCall(source, start)) {
    return macroStatement(walk, reading, start);
  }

  return declarationStatement(walk, reading);
};

/**
 * How many blocks of declarations may lie in one another: far more than a person writes, and few enough for the stack.
 */
export const DEEPEST_BLOCK = 64;

/**
 * The reading of a file at a depth of blocks. A block too deep is passed over, and its line kept.
 */
const walkOf = (source: SourceText, depth: number): Walk => {
  return {
    readBlock: ({ from, line, scope, to }) => {
      if (depth > DEEPEST_BLOCK) {
        return {
          ...undeclaring(to),
          unread: [line],
        };
      }

      const walk = walkOf(source, depth + 1);

      return readBetween(from, to, (index) => {
        return readStatement(walk, scope, index);
      });
    },
    source,
  };
};

/**
 * The name a directive defines as a macro or a constant.
 */
const DEFINITION = /^#\s*define\s+(\w+)/u;

/**
 * The constants and macros a file's directives define.
 */
const definitions = ({ directives }: SourceText): readonly Found[] => {
  return Array.flatMap(directives, (first) => {
    const place = {
      first,
      last: first,
      scope: FILE_SCOPE,
    };

    return pipe(
      first.text,
      String.match(DEFINITION),
      Option.flatMap(([, name]) => {
        return Option.fromUndefinedOr(name);
      }),
      Option.map((name) => {
        return foundAt(place, name);
      }),
      Option.toArray,
    );
  });
};

/**
 * The key of a function found with its body, none for any other declaration.
 */
const definedKey = ({ signature }: Found) => {
  return pipe(
    signature,
    Option.filter(({ hasBody }) => {
      return hasBody;
    }),
    Option.map(({ key }) => {
      return key;
    }),
    Option.toArray,
  );
};

/**
 * Whether a function found is only declared ahead of its definition further down in the file, which carries the
 * comment.
 */
const isAheadOf = (defined: HashSet.HashSet<string>) => {
  return ({ signature }: Found) => {
    return Option.exists(signature, ({ hasBody, key }) => {
      return !hasBody && HashSet.has(defined, key);
    });
  };
};

/**
 * Declarations in the order of their text.
 */
const BY_PLACE = Order.mapInput(Number.Order, ({ first }: Found) => {
  return first.start;
});

/**
 * What a file declares that needs a doc comment of its own, in the order of its text, and the stretches of it that are
 * code to run.
 */
export const outlineOf = (source: SourceText): Outline => {
  const { bodies, found, unread } = walkOf(source, 0).readBlock({
    from: 0,
    line: 1,
    scope: FILE_SCOPE,
    to: Array.length(source.code),
  });

  const defined = HashSet.fromIterable(Array.flatMap(found, definedKey));

  return {
    bodies,
    declarations: pipe(Array.appendAll(found, definitions(source)), Array.filter(Predicate.not(isAheadOf(defined))), Array.sort(BY_PLACE)),
    unread,
  };
};
