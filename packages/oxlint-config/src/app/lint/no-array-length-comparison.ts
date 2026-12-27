import { Array, Function, Match, Option, pipe, Predicate, Record } from 'effect';
import { defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { ARRAY_BY_LOCAL_EVIDENCE, isKnownArray } from '../../shared/lib/effect/known-array.ts';
import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { isReferenceTo, packageAndGlobalReferences } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * An array's length compared with a number literal: the array, the number and the operator read with the length on the
 * left.
 */
interface LengthComparison {
  readonly limit: number;
  readonly operator: string;
  readonly owner: ESTree.Expression;
}

/**
 * What a comparison asks of a length, with the number it is about: exactly it, anything else, or at least it or less
 * than it.
 */
interface Requirement {
  readonly count: number;
  readonly kind: 'atLeast' | 'exactly' | 'lessThan' | 'notExactly';
}

/**
 * The operator that reads the same comparison with its operands swapped.
 */
const MIRRORED: {
  readonly [key: string]: string;
} = {
  '!=': '!=',
  '!==': '!==',
  '<': '>',
  '<=': '>=',
  '==': '==',
  '===': '===',
  '>': '<',
  '>=': '<=',
};

/**
 * The array whose length an expression reads: the receiver of `.length`, or the argument of `Array.length(…)`, when
 * local evidence shows it is an array (`const`, annotated binding, destructured node array, literal or builder), so
 * that a string, a typed array or a DOM list is never reported.
 */
const lengthOwner = (sourceCode: SourceCode, expression: ESTree.Expression | ESTree.PrivateIdentifier): Option.Option<ESTree.Expression> => {
  const references = packageAndGlobalReferences(sourceCode, 'effect');

  return Match.value(unwrapSyntax(expression)).pipe(
    Match.discriminator('type')('MemberExpression', (member) => {
      return Option.liftPredicate(member.object, (owner) => {
        return isMemberNamed(member, 'length') && isKnownArray(sourceCode, owner, ARRAY_BY_LOCAL_EVIDENCE);
      });
    }),
    Match.discriminator('type')('CallExpression', (call) => {
      return pipe(
        Array.head(call.arguments),
        Option.filter((owner): owner is ESTree.Expression => {
          return owner.type !== 'SpreadElement' && isReferenceTo(references, call.callee, ['Array.length']);
        }),
      );
    }),
    Match.orElse(Option.none<ESTree.Expression>),
  );
};

/**
 * The number a comparison's other side names, when it is a number literal.
 */
const numberLiteral = (expression: ESTree.Expression | ESTree.PrivateIdentifier): Option.Option<number> => {
  return pipe(
    Option.liftPredicate(unwrapSyntax(expression), (unwrapped) => {
      return unwrapped.type === 'Literal';
    }),
    Option.flatMap((literal) => {
      return Option.liftPredicate(literal.value, Predicate.isNumber);
    }),
  );
};

/**
 * What a length is required to be: the kind of the requirement and the number it is about.
 */
const requirement = (kind: Requirement['kind'], count: number): Requirement => {
  return {
    count,
    kind,
  };
};

/**
 * Whether a requirement can be told by a guard: a whole number, and for a bound one a length can fail, so at least
 * one element and less than one or more. A length is never negative, so `length >= 0` is always true, `length < 0`
 * always false and `length === -1` never holds; such a comparison is constant, which no guard replaces.
 */
const isGuardable = ({ count, kind }: Requirement): boolean => {
  const lowest = Match.value(kind).pipe(Match.whenOr('exactly', 'notExactly', Function.constant(0)), Match.whenOr('atLeast', 'lessThan', Function.constant(1)), Match.exhaustive);

  return Number.isInteger(count) && count >= lowest;
};

/**
 * What a comparison operator asks of the length against a number, whether or not a guard says it.
 */
const requirementForOperator = (operator: string, limit: number): Option.Option<Requirement> => {
  return Match.value(operator).pipe(
    Match.whenOr('===', '==', () => {
      return Option.some(requirement('exactly', limit));
    }),
    Match.whenOr('!==', '!=', () => {
      return Option.some(requirement('notExactly', limit));
    }),
    Match.when('>', () => {
      return Option.some(requirement('atLeast', limit + 1));
    }),
    Match.when('>=', () => {
      return Option.some(requirement('atLeast', limit));
    }),
    Match.when('<', () => {
      return Option.some(requirement('lessThan', limit));
    }),
    Match.when('<=', () => {
      return Option.some(requirement('lessThan', limit + 1));
    }),
    Match.orElse(Option.none<Requirement>),
  );
};

/**
 * What a comparison operator asks of the length against a number: `> n` is at least `n + 1`, `<= n` is less than
 * `n + 1`; none when no guard says it.
 */
const requirementOf = (operator: string, limit: number): Option.Option<Requirement> => {
  return Option.filter(requirementForOperator(operator, limit), isGuardable);
};

/**
 * The guard that asks what a requirement asks, as the call to write for the array `owner`.
 */
const guardFor = ({ count, kind }: Requirement, owner: string): string => {
  const exactly = `Predicate.isTupleOf(${owner}, ${count})`;
  const atLeast = `Predicate.isTupleOfAtLeast(${owner}, ${count})`;

  return Match.value(kind).pipe(
    Match.when('exactly', () => {
      return Match.value(count).pipe(Match.when(0, Function.constant(`Array.isReadonlyArrayEmpty(${owner})`)), Match.orElse(Function.constant(exactly)));
    }),
    Match.when('notExactly', () => {
      return Match.value(count).pipe(Match.when(0, Function.constant(`Array.isReadonlyArrayNonEmpty(${owner})`)), Match.orElse(Function.constant(`!${exactly}`)));
    }),
    Match.when('atLeast', () => {
      return Match.value(count).pipe(Match.when(1, Function.constant(`Array.isReadonlyArrayNonEmpty(${owner})`)), Match.orElse(Function.constant(atLeast)));
    }),
    Match.when('lessThan', () => {
      return Match.value(count).pipe(Match.when(1, Function.constant(`Array.isReadonlyArrayEmpty(${owner})`)), Match.orElse(Function.constant(`!${atLeast}`)));
    }),
    Match.exhaustive,
  );
};

/**
 * The comparison of an array's length with a number literal that a binary expression makes, whichever side the length
 * is on.
 */
const lengthComparison = (sourceCode: SourceCode, node: ESTree.BinaryExpression): Option.Option<LengthComparison> => {
  const direct = Option.all({
    limit: numberLiteral(node.right),
    operator: Option.some(node.operator),
    owner: lengthOwner(sourceCode, node.left),
  });

  const swapped = Option.all({
    limit: numberLiteral(node.left),
    operator: Record.get<string, string>(MIRRORED, node.operator),
    owner: lengthOwner(sourceCode, node.right),
  });

  return Option.orElse(direct, Function.constant(swapped));
};

/**
 * Requires an array's length to be compared through the Effect guards: `Array.isReadonlyArrayEmpty` and
 * `Array.isReadonlyArrayNonEmpty` for zero, `Predicate.isTupleOf` for an exact count and `Predicate.isTupleOfAtLeast`
 * for a lower bound, which also narrow the array, instead of comparing `.length` (or `Array.length(…)`) with a number
 * literal. The rule sees only the syntax tree, so it reports a receiver that local evidence shows is an array (an array
 * literal, an array builder, a call of an `Array` function of `effect`, a binding annotated as an array, a `const` of
 * one, or a binding destructured from the `arguments` or `params` of an ESTree node); a string, a typed array or a DOM
 * list is never reported, and neither is a receiver whose type the tree does not show.
 */
export const noArrayLengthComparison = defineRule({
  create: (context) => {
    return {
      BinaryExpression: (node) => {
        const guard = pipe(
          lengthComparison(context.sourceCode, node),
          Option.flatMap(({ limit, operator, owner }) => {
            return Option.map(requirementOf(operator, limit), (asked) => {
              return guardFor(asked, context.sourceCode.getText(owner));
            });
          }),
        );

        Option.match(guard, {
          onNone: Function.constVoid,
          onSome: (text) => {
            context.report({
              data: {
                guard: text,
              },
              messageId: 'lengthComparison',
              node,
            });
          },
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require an array length to be compared through Array.isReadonlyArrayEmpty, Array.isReadonlyArrayNonEmpty, Predicate.isTupleOf or Predicate.isTupleOfAtLeast.',
    },
    messages: {
      lengthComparison: 'Do not compare an array length with a number. Use `{{guard}}` from `effect`, which also narrows the array.',
    },
    type: 'suggestion',
  },
});
