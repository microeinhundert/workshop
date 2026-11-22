import { Array, Function, HashSet, Match, Option, Predicate } from 'effect';
import { defineRule, type ESTree, type Scope, type Variable } from 'vite-plus/lint/plugins';

import { type BroadTypeKind, broadTypeKind, isDefinitelyNarrowerRecordType, isDefinitelyObjectType } from '../shared/broad-types.ts';
import { enclosingBoundary } from '../shared/function-boundary.ts';
import { unwrapParentheses } from '../shared/parentheses.ts';
import { isTypeAssertion, type TypeAssertion } from '../shared/type-assertions.ts';
import { typesHaveSameSyntax } from '../shared/type-syntax.ts';

/**
 * Expressions whose value is established by their own syntax.
 */
const SELF_EVIDENT_EXPRESSION_TYPES = HashSet.make('ArrayExpression', 'ArrowFunctionExpression', 'ClassExpression', 'FunctionExpression', 'Literal', 'NewExpression', 'ObjectExpression', 'TemplateLiteral');

/**
 * Proof that a value was known before it was widened, with its precise type when the code states one.
 */
interface KnownValueEvidence {
  readonly type: Option.Option<ESTree.TSType>;
}

/**
 * Where evidence is searched: the file's scopes, the function flow it must stay in, and the variables already followed.
 */
interface EvidenceSearch {
  readonly boundary: ESTree.Node;
  readonly scopes: readonly Scope[];
  readonly visited: readonly Variable[];
}

/**
 * A binding identifier together with the type its annotation states.
 */
interface AnnotatedIdentifier {
  readonly annotation: ESTree.TSType;
  readonly identifier: ESTree.Node;
}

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
 * Variable an identifier resolves to, read from the reference the scope analysis recorded for its exact span.
 */
const resolvedVariable = (scopes: readonly Scope[], identifier: ESTree.IdentifierReference): Option.Option<Variable> => {
  const reference = Array.findFirst(scopes, (scope) => {
    return Array.findFirst(scope.references, (candidate) => {
      return candidate.identifier.start === identifier.start && candidate.identifier.end === identifier.end;
    });
  });

  return Option.flatMap(reference, (found) => {
    return Option.fromNullOr(found.resolved);
  });
};

/**
 * Whether the search already followed a variable, compared by identity.
 */
const isVisited = (search: EvidenceSearch, variable: Variable): boolean => {
  return Array.some(search.visited, (visited) => {
    return visited === variable;
  });
};

/**
 * Declarator that defines a variable, when it is declared with `const`, `let` or `var`.
 */
const variableDeclarator = (variable: Variable): Option.Option<ESTree.VariableDeclarator> => {
  return Array.findFirst(variable.defs, (definition) => {
    if (definition.type !== 'Variable' || definition.node.type !== 'VariableDeclarator') {
      return Option.none();
    }

    return Option.some(definition.node);
  });
};

/**
 * Whether a declarator binds a `const` with an initializer that is never reassigned.
 */
const isStableConst = (
  declarator: ESTree.VariableDeclarator,
  variable: Variable,
): declarator is ESTree.VariableDeclarator & {
  readonly init: ESTree.Expression;
} => {
  return (
    declarator.parent.type === 'VariableDeclaration' &&
    declarator.parent.kind === 'const' &&
    declarator.init !== null &&
    !Array.some(variable.references, (reference) => {
      return reference.isWrite() && !reference.init;
    })
  );
};

/**
 * Evidence from a stated type, unless that type is itself broad.
 */
const statedTypeEvidence = (type: ESTree.TSType): Option.Option<KnownValueEvidence> => {
  if (Option.isSome(broadTypeKind(type))) {
    return Option.none();
  }

  return Option.some({
    type: Option.some(type),
  });
};

/**
 * First identifier of a variable that carries a type annotation, with that annotation.
 */
const annotatedIdentifier = (variable: Variable): Option.Option<AnnotatedIdentifier> => {
  return Array.findFirst(variable.identifiers, (identifier) => {
    if (Predicate.isNullish(identifier.typeAnnotation)) {
      return Option.none();
    }

    return Option.some({
      annotation: identifier.typeAnnotation.typeAnnotation,
      identifier,
    });
  });
};

/**
 * Evidence from an annotated binding, which counts only inside the function flow being searched.
 */
const annotationEvidence = (annotated: AnnotatedIdentifier, boundary: ESTree.Node): Option.Option<KnownValueEvidence> => {
  if (enclosingBoundary(annotated.identifier) !== boundary) {
    return Option.none();
  }

  return statedTypeEvidence(annotated.annotation);
};

/**
 * Initializer of a variable bound by a stable `const` in the function flow being searched.
 */
const stableInitializer = (variable: Variable, boundary: ESTree.Node): Option.Option<ESTree.Expression> => {
  return Option.flatMap(variableDeclarator(variable), (declarator) => {
    if (!isStableConst(declarator, variable) || enclosingBoundary(declarator) !== boundary) {
      return Option.none();
    }

    return Option.some(declarator.init);
  });
};

/**
 * Variable an expression refers to when it is an identifier, or none for any other expression.
 */
const referencedVariable = (scopes: readonly Scope[], expression: ESTree.Expression): Option.Option<Variable> => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return resolvedVariable(scopes, identifier);
    }),
    Match.orElse(Option.none<Variable>),
  );
};

/**
 * Evidence that an expression holds a known value: a non-broad assertion, self-evident syntax, or a binding traced to one.
 * A binding counts through its own non-broad annotation, or else through the stable `const` initializer it was bound to.
 */
const knownValueEvidence = (expression: ESTree.Expression, search: EvidenceSearch): Option.Option<KnownValueEvidence> => {
  const unwrapped = unwrapParentheses(expression);

  if (isTypeAssertion(unwrapped)) {
    return statedTypeEvidence(unwrapped.typeAnnotation);
  }

  if (HashSet.has(SELF_EVIDENT_EXPRESSION_TYPES, unwrapped.type)) {
    return Option.some({
      type: Option.none(),
    });
  }

  return Option.flatMap(referencedVariable(search.scopes, unwrapped), (variable) => {
    if (isVisited(search, variable)) {
      return Option.none();
    }

    const annotated = annotatedIdentifier(variable);

    if (Option.isSome(annotated)) {
      return annotationEvidence(annotated.value, search.boundary);
    }

    return Option.flatMap(stableInitializer(variable, search.boundary), (initializer) => {
      return knownValueEvidence(initializer, {
        ...search,
        visited: [...search.visited, variable],
      });
    });
  });
};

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
 * How a stable `const` declaration widens its value, through its annotation or an initializer assertion, and the value it widens.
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
      return unwrapParentheses(widening.expression);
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
const widenedBinding = (variable: Variable, scopes: readonly Scope[]): Option.Option<WidenedBinding> => {
  return Option.flatMap(variableDeclarator(variable), (declarator) => {
    if (!isStableConst(declarator, variable) || declarator.id.type !== 'Identifier') {
      return Option.none();
    }

    const boundary = enclosingBoundary(declarator);

    return Option.flatMap(declarationWidening(declarator.id, declarator.init), ({ broadKind, widened }) => {
      return Option.map(
        knownValueEvidence(widened, {
          boundary,
          scopes,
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
 * Whether an assertion narrows a widened binding back to a type its known value already had.
 * After a top type any non-broad assertion recreates evidence; after `object` or an open record, only object or narrower record types do.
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
    Match.orElse(() => {
      return restatesKnownType(sourceText, binding, assertedType) || isDefinitelyNarrowerRecordType(assertedType);
    }),
  );
};

/**
 * Whether an assertion, later in the same function flow as a widening binding, recreates the evidence it discarded.
 */
const recreatesEvidence = (sourceText: string, assertion: TypeAssertion, binding: WidenedBinding): boolean => {
  return assertion.start > binding.declaredAt && enclosingBoundary(assertion) === binding.boundary && assertionIsNarrower(sourceText, binding, assertion.typeAnnotation);
};

/**
 * Detects immutable local bindings that erase a known type and are later asserted back to a narrower type.
 */
export const noWidenThenAssert = defineRule({
  create: (context) => {
    /**
     * Reports an assertion on a widened binding that narrows it back.
     */
    const checkAssertion = (assertion: TypeAssertion) => {
      const variable = referencedVariable(context.sourceCode.scopeManager.scopes, unwrapParentheses(assertion.expression));

      const widened = Option.flatMap(variable, (resolved) => {
        return widenedBinding(resolved, context.sourceCode.scopeManager.scopes);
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
