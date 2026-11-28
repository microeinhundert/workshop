import { Array, Function, Match, Option, pipe, String } from 'effect';
import { type Context, defineRule, type ESTree, type Fixer } from 'vite-plus/lint/plugins';

/**
 * Declarations of a property that can be marked optional with `?`: members of interfaces and object type literals, and
 * class fields.
 */
type OptionalProperty = ESTree.PropertyDefinition | ESTree.TSPropertySignature;

/**
 * The source offsets a fix removes, from `start` up to `end`.
 */
interface Span {
  readonly end: number;
  readonly start: number;
}

/**
 * The members of the union an optional property is annotated with, when it is optional and its annotation is one.
 */
const optionalUnionMembers = (property: OptionalProperty): Option.Option<readonly ESTree.TSType[]> => {
  return Option.fromUndefinedOr(property.typeAnnotation?.typeAnnotation).pipe(
    Option.filter(() => {
      return property.optional === true;
    }),
    Option.flatMap((annotation) => {
      return Match.value(annotation).pipe(
        Match.when(
          {
            type: 'TSUnionType',
          },
          (union) => {
            return Option.some<readonly ESTree.TSType[]>(union.types);
          },
        ),
        Match.orElse(() => {
          return Option.none<readonly ESTree.TSType[]>();
        }),
      );
    }),
  );
};

/**
 * The positions of the `undefined` members of a union.
 */
const undefinedPositions = (members: readonly ESTree.TSType[]) => {
  return Array.flatMap(members, (member, index) => {
    return Match.value(member.type).pipe(
      Match.when('TSUndefinedKeyword', () => {
        return [index];
      }),
      Match.orElse(() => {
        return [];
      }),
    );
  });
};

/**
 * The span that removes the first member of a union together with the `|` after it, keeping whatever opens the next
 * member, such as its parenthesis.
 */
const leadingSpan = (text: string, member: ESTree.TSType, next: ESTree.TSType): Span => {
  const between = pipe(text, String.slice(member.range[1], next.range[0]));

  const barIndex = pipe(
    between,
    String.indexOf('|'),
    Option.getOrElse(() => {
      return 0;
    }),
  );

  const afterPipe = pipe(between, String.slice(barIndex + 1));

  return {
    end: next.range[0] - String.trimStart(afterPipe).length,
    start: member.range[0],
  };
};

/**
 * The span that removes a later member of a union together with the `|` before it, keeping whatever closes the
 * previous member, such as its parenthesis.
 */
const trailingSpan = (text: string, previous: ESTree.TSType, member: ESTree.TSType): Span => {
  const between = pipe(text, String.slice(previous.range[1], member.range[0]));

  const barIndex = pipe(
    between,
    String.lastIndexOf('|'),
    Option.getOrElse(() => {
      return 0;
    }),
  );

  return {
    end: member.range[1],
    start: previous.range[1] + pipe(between, String.slice(0, barIndex), String.trimEnd).length,
  };
};

/**
 * The span that removes the `undefined` member at a position of a union and the `|` that joins it to its neighbour.
 */
const undefinedSpan = (text: string, members: readonly ESTree.TSType[], index: number): Option.Option<Span> => {
  return Option.flatMap(Array.get(members, index), (member) => {
    return Option.match(Array.get(members, index - 1), {
      onNone: () => {
        return Option.map(Array.get(members, index + 1), (next) => {
          return leadingSpan(text, member, next);
        });
      },
      onSome: (previous) => {
        return Option.some(trailingSpan(text, previous, member));
      },
    });
  });
};

/**
 * The fix that drops a union's one `undefined` member; a union that names it more than once is left to be fixed by hand.
 */
const undefinedRemoval = (text: string, members: readonly ESTree.TSType[], positions: readonly number[]) => {
  const span = Option.flatMap(Option.liftPredicate(positions, Array.isReadonlyArrayNonEmpty), (named) => {
    return Option.flatMap(
      Option.liftPredicate(named, (all) => {
        return Array.length(all) === 1;
      }),
      (single) => {
        return undefinedSpan(text, members, Array.headNonEmpty(single));
      },
    );
  });

  return Option.map(span, ({ end, start }) => {
    return (fixer: Fixer) => {
      return fixer.removeRange([start, end]);
    };
  });
};

/**
 * Reports an optional property whose union type also names `undefined`; when the union names it once, the fix drops
 * it, leaving the optional marker alone to say the property may be absent.
 */
const checkProperty = (context: Context, property: OptionalProperty) => {
  Option.match(optionalUnionMembers(property), {
    onNone: Function.constVoid,
    onSome: (members) => {
      const positions = undefinedPositions(members);

      if (Array.isReadonlyArrayEmpty(positions)) {
        return;
      }

      const diagnostic = {
        messageId: 'optionalUndefined',
        node: property,
      };

      Option.match(undefinedRemoval(context.sourceCode.text, members, positions), {
        onNone: () => {
          context.report(diagnostic);
        },
        onSome: (fix) => {
          context.report({
            ...diagnostic,
            fix,
          });
        },
      });
    },
  });
};

/**
 * Rejects an optional property that also adds `undefined` to its type (`name?: string | undefined`): the optional
 * marker alone states that the property may be absent, so the property is declared `name?: string`.
 */
export const noOptionalUndefined = defineRule({
  create: (context) => {
    return {
      PropertyDefinition: (node) => {
        checkProperty(context, node);
      },
      TSPropertySignature: (node) => {
        checkProperty(context, node);
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow `| undefined` in the type of an optional property; the `?` alone marks it optional.',
    },
    fixable: 'code',
    messages: {
      optionalUndefined: 'Do not add `undefined` to the type of an optional property. Declare it optional only (`name?: T`), and omit the property instead of setting it to `undefined`.',
    },
    type: 'suggestion',
  },
});
