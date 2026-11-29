import { Array, HashSet, Match, Option, pipe } from 'effect';
import type { ESTree, SourceCode, Variable } from 'vite-plus/lint/plugins';

import { broadTypeKind } from './broad-types.ts';
import { enclosingBoundary } from './function-boundary.ts';
import { stableConstInitializer, variableDeclarator, variableTypeAnnotation } from './local-definitions.ts';
import { unwrapParentheses } from './parentheses.ts';
import { resolveVariable } from './scope.ts';
import { isTypeAssertion } from './type-assertions.ts';
import { isVisited } from './value-evidence.ts';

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
 * Where evidence is searched: the file, the function flow it must stay in, and the variables already followed.
 */
export interface EvidenceSearch {
  readonly boundary: ESTree.Node;
  readonly sourceCode: SourceCode;
  readonly visited: readonly Variable[];
}

/**
 * Follows the evidence of an initializer a binding leads to, with the binding marked visited.
 */
type FollowEvidence = (expression: ESTree.Expression, search: EvidenceSearch) => Option.Option<KnownValueEvidence>;

/**
 * Whether an expression establishes its value by its own syntax.
 */
const isSelfEvident = (expression: ESTree.Expression): boolean => {
  return HashSet.has(SELF_EVIDENT_EXPRESSION_TYPES, expression.type);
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
 * Evidence from a binding's annotation, which counts only when the binding is declared in the function flow being
 * searched.
 */
const annotationEvidence = (variable: Variable, annotation: ESTree.TSTypeAnnotation, boundary: ESTree.Node): Option.Option<KnownValueEvidence> => {
  const isInBoundary = Array.some(variable.identifiers, (identifier) => {
    return enclosingBoundary(identifier) === boundary;
  });

  if (!isInBoundary) {
    return Option.none();
  }

  return statedTypeEvidence(annotation.typeAnnotation);
};

/**
 * Initializer of a variable bound by a stable `const` in the function flow being searched.
 */
const stableInitializer = (variable: Variable, boundary: ESTree.Node): Option.Option<ESTree.Expression> => {
  return pipe(
    variableDeclarator(variable),
    Option.filter((declarator) => {
      return enclosingBoundary(declarator) === boundary;
    }),
    Option.flatMap(() => {
      return stableConstInitializer(variable);
    }),
  );
};

/**
 * Variable an expression refers to when it is an identifier, or none for any other expression.
 */
export const referencedVariable = (sourceCode: SourceCode, expression: ESTree.Expression): Option.Option<Variable> => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return resolveVariable(sourceCode, identifier);
    }),
    Match.orElse(Option.none<Variable>),
  );
};

/**
 * Evidence a binding an expression refers to carries: its own non-broad annotation, or else what `follow` finds in the
 * stable `const` initializer it was bound to.
 */
const bindingEvidence = (expression: ESTree.Expression, search: EvidenceSearch, follow: FollowEvidence): Option.Option<KnownValueEvidence> => {
  return Option.flatMap(referencedVariable(search.sourceCode, expression), (variable) => {
    if (isVisited(search.visited, variable)) {
      return Option.none();
    }

    const annotation = variableTypeAnnotation(search.sourceCode, variable);

    if (Option.isSome(annotation)) {
      return annotationEvidence(variable, annotation.value, search.boundary);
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
