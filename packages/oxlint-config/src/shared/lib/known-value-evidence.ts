import { Array, HashSet, Match, Option, pipe } from 'effect';
import type { ESTree, Scope, Variable } from 'vite-plus/lint/plugins';

import { broadTypeKind } from './broad-types.ts';
import { enclosingBoundary } from './function-boundary.ts';
import { isNodeOfType } from './node-types.ts';
import { unwrapParentheses } from './parentheses.ts';
import { isStableConst } from './stable-const.ts';
import { isTypeAssertion } from './type-assertions.ts';

/**
 * Expressions whose value is established by their own syntax.
 */
const SELF_EVIDENT_EXPRESSION_TYPES = HashSet.make('ArrayExpression', 'ArrowFunctionExpression', 'ClassExpression', 'FunctionExpression', 'Literal', 'NewExpression', 'ObjectExpression', 'TemplateLiteral');

/**
 * Proof that a value was known before it was widened, with its precise type when the code states one.
 */
export interface KnownValueEvidence {
  readonly type: Option.Option<ESTree.TSType>;
}

/**
 * Where evidence is searched: the file's scopes, the function flow it must stay in, and the variables already followed.
 */
export interface EvidenceSearch {
  readonly boundary: ESTree.Node;
  readonly scopes: readonly Scope[];
  readonly visited: readonly Variable[];
}

/**
 * Follows the evidence of an initializer a binding leads to, with the binding marked visited.
 */
type FollowEvidence = (expression: ESTree.Expression, search: EvidenceSearch) => Option.Option<KnownValueEvidence>;

/**
 * A binding identifier together with the type its annotation states.
 */
interface AnnotatedIdentifier {
  readonly annotation: ESTree.TSType;
  readonly identifier: ESTree.Node;
}

/**
 * Whether an expression establishes its value by its own syntax.
 */
const isSelfEvident = (expression: ESTree.Expression): boolean => {
  return HashSet.has(SELF_EVIDENT_EXPRESSION_TYPES, expression.type);
};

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
export const variableDeclarator = (variable: Variable): Option.Option<ESTree.VariableDeclarator> => {
  return Array.findFirst(variable.defs, (definition) => {
    if (definition.type !== 'Variable' || definition.node.type !== 'VariableDeclarator') {
      return Option.none();
    }

    return Option.some(definition.node);
  });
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
 * Type annotation of a binding identifier: its own, or that of the rest parameter it is the argument of
 * (`...items: Item[]`).
 */
const bindingAnnotation = (identifier: ESTree.BindingIdentifier): Option.Option<ESTree.TSTypeAnnotation> => {
  return Option.orElse(Option.fromNullishOr(identifier.typeAnnotation), () => {
    return pipe(
      Option.fromNullishOr(identifier.parent),
      Option.filter(isNodeOfType('RestElement')),
      Option.flatMap((rest) => {
        return Option.fromNullishOr(rest.typeAnnotation);
      }),
    );
  });
};

/**
 * First identifier of a variable that carries a type annotation, with that annotation.
 */
const annotatedIdentifier = (variable: Variable): Option.Option<AnnotatedIdentifier> => {
  return Array.findFirst(variable.identifiers, (identifier) => {
    return Option.map(bindingAnnotation(identifier), (annotation) => {
      return {
        annotation: annotation.typeAnnotation,
        identifier,
      };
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
export const referencedVariable = (scopes: readonly Scope[], expression: ESTree.Expression): Option.Option<Variable> => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return resolvedVariable(scopes, identifier);
    }),
    Match.orElse(Option.none<Variable>),
  );
};

/**
 * Evidence a binding an expression refers to carries: its own non-broad annotation, or else what `follow` finds in the
 * stable `const` initializer it was bound to.
 */
const bindingEvidence = (expression: ESTree.Expression, search: EvidenceSearch, follow: FollowEvidence): Option.Option<KnownValueEvidence> => {
  return Option.flatMap(referencedVariable(search.scopes, expression), (variable) => {
    if (isVisited(search, variable)) {
      return Option.none();
    }

    const annotated = annotatedIdentifier(variable);

    if (Option.isSome(annotated)) {
      return annotationEvidence(annotated.value, search.boundary);
    }

    return Option.flatMap(stableInitializer(variable, search.boundary), (initializer) => {
      return follow(initializer, {
        ...search,
        visited: [...search.visited, variable],
      });
    });
  });
};

/**
 * Evidence that an expression holds a known value: a non-broad assertion or `satisfies` check, self-evident syntax, or a
 * binding traced to one, read through non-null assertions.
 * A binding counts through its own non-broad annotation, or else through the stable `const` initializer it was bound to.
 */
export const knownValueEvidence = (expression: ESTree.Expression, search: EvidenceSearch): Option.Option<KnownValueEvidence> => {
  return Match.value(unwrapParentheses(expression)).pipe(
    Match.withReturnType<Option.Option<KnownValueEvidence>>(),
    Match.when(isTypeAssertion, (assertion) => {
      return statedTypeEvidence(assertion.typeAnnotation);
    }),
    Match.discriminator('type')('TSSatisfiesExpression', (check) => {
      return Option.orElse(statedTypeEvidence(check.typeAnnotation), () => {
        return knownValueEvidence(check.expression, search);
      });
    }),
    Match.discriminator('type')('TSNonNullExpression', (nonNull) => {
      return knownValueEvidence(nonNull.expression, search);
    }),
    Match.when(isSelfEvident, () => {
      return Option.some({
        type: Option.none(),
      });
    }),
    Match.orElse((other) => {
      return bindingEvidence(other, search, knownValueEvidence);
    }),
  );
};
