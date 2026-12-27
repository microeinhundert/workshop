import { Function, Match, Option, pipe, String } from 'effect';
import { defineRule, type ESTree, type SourceCode, type Variable } from 'vite-plus/lint/plugins';

import { type BroadTypeKind, broadTypeKind, isDefinitelyNarrowerRecordType, isDefinitelyObjectType } from '../../shared/lib/broad-types.ts';
import { isStableConst } from '../../shared/lib/const-initializers.ts';
import { enclosingBoundary } from '../../shared/lib/function-boundary.ts';
import { knownValueEvidence, type KnownValueEvidence, referencedVariable } from '../../shared/lib/known-value-evidence.ts';
import { isTypeAssertion, type TypeAssertion } from '../../shared/lib/type-assertions.ts';
import { unwrapTypeParentheses } from '../../shared/lib/type-parentheses.ts';
import { unwrapCheckedExpression, unwrapParentheses } from '../../shared/lib/typed-wrappers.ts';
import { variableDeclarator } from '../../shared/lib/variable-bindings.ts';

/**
 * Whether a type is written the same as another one, ignoring whitespace and wrapping parentheses.
 */
const typesHaveSameSyntax = (sourceText: string, left: ESTree.TSType, right: ESTree.TSType): boolean => {
  /**
   * Source text of a type without whitespace.
   */
  const normalizedText = (type: ESTree.TSType) => {
    const unwrapped = unwrapTypeParentheses(type);

    return pipe(sourceText, String.slice(unwrapped.start, unwrapped.end), String.replaceAll(/\s+/gu, ''));
  };

  return normalizedText(left) === normalizedText(right);
};

/**
 * The broad kind a declaration widens to, and the expression whose value it widens.
 */
interface Widening {
  readonly broadKind: BroadTypeKind;
  readonly widened: ESTree.Expression;
}

/**
 * A constant binding that widens a known value to a broad type.
 */
interface WidenedBinding {
  readonly boundary: ESTree.Node;
  readonly broadKind: BroadTypeKind;
  readonly declaredAt: number;
  readonly evidence: KnownValueEvidence;
}

/**
 * Assertion in a `const` initializer that widens the value to a broad type (`value as unknown`).
 */
const wideningAssertion = (initializer: ESTree.Expression): Option.Option<TypeAssertion> => {
  const unwrapped = unwrapParentheses(initializer);

  if (!isTypeAssertion(unwrapped) || Option.isNone(broadTypeKind(unwrapped.typeAnnotation))) {
    return Option.none();
  }

  return Option.some(unwrapped);
};

/**
 * How a stable `const` declaration widens its value, through its annotation or an initializer assertion, and the value
 * it widens.
 */
const declarationWidening = (binding: ESTree.BindingIdentifier, initializer: ESTree.Expression): Option.Option<Widening> => {
  const assertion = wideningAssertion(initializer);

  const declaredKind = Option.flatMap(Option.fromNullishOr(binding.typeAnnotation), (annotation) => {
    return broadTypeKind(annotation.typeAnnotation);
  });

  const broadKind = Option.orElse(declaredKind, () => {
    return Option.flatMap(assertion, (widening) => {
      return broadTypeKind(widening.typeAnnotation);
    });
  });

  const widened = Option.match(assertion, {
    onNone: Function.constant(initializer),
    onSome: (widening) => {
      return unwrapCheckedExpression(widening.expression);
    },
  });

  return Option.map(broadKind, (kind) => {
    return {
      broadKind: kind,
      widened,
    };
  });
};

/**
 * Stable `const` binding of a variable that widens a value known from its initializer.
 */
const widenedBinding = (variable: Variable, sourceCode: SourceCode): Option.Option<WidenedBinding> => {
  return Option.flatMap(variableDeclarator(variable), (declarator) => {
    if (!isStableConst(declarator, variable) || declarator.id.type !== 'Identifier') {
      return Option.none();
    }

    const boundary = enclosingBoundary(declarator);

    return Option.flatMap(declarationWidening(declarator.id, declarator.init), ({ broadKind, widened }) => {
      return Option.map(
        knownValueEvidence(widened, {
          boundary,
          sourceCode,
          visited: [variable],
        }),
        (evidence) => {
          return {
            boundary,
            broadKind,
            declaredAt: declarator.end,
            evidence,
          };
        },
      );
    });
  });
};

/**
 * Whether an asserted type is written exactly as the type the binding's known value had.
 */
const restatesKnownType = (sourceText: string, binding: WidenedBinding, assertedType: ESTree.TSType): boolean => {
  return Option.exists(binding.evidence.type, (knownType) => {
    return typesHaveSameSyntax(sourceText, knownType, assertedType);
  });
};

/**
 * Whether an assertion narrows a widened binding back to a type its known value already had. After a top type any
 * non-broad assertion recreates evidence; after `object` or an open record, only object or narrower record types do.
 */
const assertionIsNarrower = (sourceText: string, binding: WidenedBinding, assertedType: ESTree.TSType): boolean => {
  if (Option.isSome(broadTypeKind(assertedType))) {
    return false;
  }

  return Match.value(binding.broadKind).pipe(
    Match.when('top', Function.constTrue),
    Match.when('object', () => {
      return restatesKnownType(sourceText, binding, assertedType) || isDefinitelyObjectType(assertedType);
    }),
    Match.when('record', () => {
      return restatesKnownType(sourceText, binding, assertedType) || isDefinitelyNarrowerRecordType(assertedType);
    }),
    Match.exhaustive,
  );
};

/**
 * Whether an assertion sits in the function flow of a widening binding and narrows the type the binding erased.
 */
const narrowsInBoundary = (sourceText: string, assertion: TypeAssertion, binding: WidenedBinding): boolean => {
  return enclosingBoundary(assertion) === binding.boundary && assertionIsNarrower(sourceText, binding, assertion.typeAnnotation);
};

/**
 * Whether an assertion, later in the same function flow as a widening binding, recreates the evidence it discarded.
 */
const recreatesEvidence = (sourceText: string, assertion: TypeAssertion, binding: WidenedBinding): boolean => {
  return assertion.start > binding.declaredAt && narrowsInBoundary(sourceText, assertion, binding);
};

/**
 * Detects immutable local bindings that erase a known type and are later asserted back to a narrower type.
 */
export const noWidenThenAssert = defineRule({
  create: (context) => {
    /**
     * Reports an assertion on a widened binding that narrows it back, also through `!` and `satisfies` on the binding.
     */
    const checkAssertion = (assertion: TypeAssertion) => {
      const variable = referencedVariable(context.sourceCode, unwrapCheckedExpression(assertion.expression));

      const widened = Option.flatMap(variable, (resolved) => {
        return widenedBinding(resolved, context.sourceCode);
      });

      if (
        Option.isNone(variable) ||
        !Option.exists(widened, (binding) => {
          return recreatesEvidence(context.sourceCode.text, assertion, binding);
        })
      ) {
        return;
      }

      context.report({
        data: {
          name: variable.value.name,
        },
        messageId: 'widenThenAssert',
        node: assertion,
      });
    };

    return {
      TSAsExpression: checkAssertion,
      TSTypeAssertion: checkAssertion,
    };
  },
  meta: {
    docs: {
      description: 'Disallow local const flows that explicitly widen a known value before asserting the widened binding to a narrower type.',
    },
    messages: {
      widenThenAssert: 'Binding "{{name}}" discards type evidence and later recreates it with an assertion. Keep the precise type from initialization through use; parse boundary input once.',
    },
    type: 'problem',
  },
});
