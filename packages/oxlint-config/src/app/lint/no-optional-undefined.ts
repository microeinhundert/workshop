import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';
import { type Context, defineRule, type ESTree, type Fix, type Fixer } from 'vite-plus/lint/plugins';

import { createTypeAliasEnvironment, keywordMatcher, resolvedTypeMatchesThrough, type TypeAliasEnvironment, UNDEFINED_KEEPING_WRAPPERS } from '../../shared/lib/type-alias-resolution.ts';

/**
 * Declarations of a property that can be marked optional with `?`: members of interfaces and object type literals, and
 * class fields.
 */
type OptionalProperty = ESTree.PropertyDefinition | ESTree.TSPropertySignature;

/**
 * Matches `undefined`, alone, parenthesized, in a union, through a local alias or inside a transparent wrapper other
 * than `NonNullable`.
 */
const UNDEFINED_TYPE = keywordMatcher('TSUndefinedKeyword');

/**
 * What a file's checks share: its rule context and its type aliases.
 */
interface Lookups {
  readonly context: Context;
  readonly environment: TypeAliasEnvironment;
}

/**
 * An optional declaration with the type it is annotated with: an optional property or an optional mapped type.
 */
interface OptionalSlot {
  readonly node: ESTree.Node;
  readonly type: ESTree.TSType;
}

/**
 * The source offsets a fix removes.
 */
interface Span {
  /**
   * The offset the removal ends at, excluded.
   */
  readonly end: number;
  /**
   * The offset the removal starts at.
   */
  readonly start: number;
}

/**
 * The slot of a property marked optional with `?` and annotated with a type, or none.
 */
const propertySlot = (property: OptionalProperty): Option.Option<OptionalSlot> => {
  return pipe(
    Option.fromUndefinedOr(property.typeAnnotation?.typeAnnotation),
    Option.filter(() => {
      return property.optional === true;
    }),
    Option.map((type) => {
      return {
        node: property,
        type,
      };
    }),
  );
};

/**
 * The slot of a mapped type whose members are made optional (`[K in Keys]?: T`, `+?`) and that names their type, or
 * none.
 */
const mappedSlot = (mapped: ESTree.TSMappedType): Option.Option<OptionalSlot> => {
  return pipe(
    Option.fromNullOr(mapped.typeAnnotation),
    Option.filter(() => {
      return mapped.optional === true || mapped.optional === '+';
    }),
    Option.map((type) => {
      return {
        node: mapped,
        type,
      };
    }),
  );
};

/**
 * The members of a union type written in place, or none for any other type.
 */
const unionMembers = (type: ESTree.TSType): Option.Option<readonly ESTree.TSType[]> => {
  return Match.value(type).pipe(
    Match.withReturnType<Option.Option<readonly ESTree.TSType[]>>(),
    Match.discriminator('type')('TSUnionType', (union) => {
      return Option.some(union.types);
    }),
    Match.orElse(() => {
      return Option.none();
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
      Match.orElse(Function.constant([])),
    );
  });
};

/**
 * The span that removes the first member of a union together with the `|` after it, keeping whatever opens the next
 * member, such as its parenthesis.
 */
const leadingSpan = (text: string, member: ESTree.TSType, next: ESTree.TSType): Span => {
  const between = pipe(text, String.slice(member.range[1], next.range[0]));

  const barIndex = pipe(between, String.indexOf('|'), Option.getOrElse(Function.constant(0)));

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

  const barIndex = pipe(between, String.lastIndexOf('|'), Option.getOrElse(Function.constant(0)));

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
 * The fix that drops a union's one `undefined` member; a union that names it more than once is left to be fixed by
 * hand.
 */
const undefinedRemoval = (text: string, members: readonly ESTree.TSType[], positions: readonly number[]) => {
  const span = Option.flatMap(Option.liftPredicate(positions, Array.isReadonlyArrayNonEmpty), (named) => {
    return Option.flatMap(
      Option.liftPredicate(named, (all) => {
        return Predicate.isTupleOf(all, 1);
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
 * Reports an optional slot, with the removal of its `undefined` as a suggestion where there is one: a plain `--fix`
 * would change the type of an exported property under its callers.
 */
const reportSlot = (context: Context, slot: OptionalSlot, removal: Option.Option<(fixer: Fixer) => Fix>) => {
  const diagnostic = {
    messageId: 'optionalUndefined',
    node: slot.node,
  };

  Option.match(removal, {
    onNone: () => {
      context.report(diagnostic);
    },
    onSome: (fix) => {
      context.report({
        ...diagnostic,
        suggest: [
          {
            fix,
            messageId: 'dropUndefined',
          },
        ],
      });
    },
  });
};

/**
 * Reports an optional slot whose type admits `undefined`: in a union written in place, through a local alias, or as
 * the whole type. When a union written in place names it once, the fix drops it, leaving the optional marker alone to
 * say the property may be absent; any other form is left to be fixed by hand.
 */
const checkSlot = ({ context, environment }: Lookups, slot: OptionalSlot) => {
  const match = {
    environment,
    wrappers: UNDEFINED_KEEPING_WRAPPERS,
  };

  if (!resolvedTypeMatchesThrough(slot.type, match, UNDEFINED_TYPE)) {
    return;
  }

  const removal = Option.flatMap(unionMembers(slot.type), (members) => {
    return undefinedRemoval(context.sourceCode.text, members, undefinedPositions(members));
  });

  reportSlot(context, slot, removal);
};

/**
 * Checks the slot a declaration has, if it is optional and annotated.
 */
const checkOptional = (lookups: Lookups, slot: Option.Option<OptionalSlot>) => {
  Option.match(slot, {
    onNone: Function.constVoid,
    onSome: (present) => {
      checkSlot(lookups, present);
    },
  });
};

/**
 * Rejects an optional property or mapped type that also admits `undefined` in its type (`name?: string | undefined`,
 * `name?: Maybe<string>` with a local `Maybe` that adds it, `[K in Keys]?: T | undefined`): the optional marker alone
 * states that the property may be absent, so the property is declared `name?: string`.
 */
export const noOptionalUndefined = defineRule({
  create: (context) => {
    const lookups = {
      context,
      environment: createTypeAliasEnvironment(context.sourceCode.ast, context.sourceCode.visitorKeys),
    };

    return {
      PropertyDefinition: (node) => {
        checkOptional(lookups, propertySlot(node));
      },
      TSMappedType: (node) => {
        checkOptional(lookups, mappedSlot(node));
      },
      TSPropertySignature: (node) => {
        checkOptional(lookups, propertySlot(node));
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow `| undefined` in the type of an optional property; the `?` alone marks it optional.',
    },
    hasSuggestions: true,
    messages: {
      dropUndefined: 'Drop `| undefined`; callers that pass `undefined` explicitly then fail to compile, so check them.',
      optionalUndefined: 'Do not add `undefined` to the type of an optional property. Declare it optional only (`name?: T`), and omit the property instead of setting it to `undefined`.',
    },
    type: 'suggestion',
  },
});
