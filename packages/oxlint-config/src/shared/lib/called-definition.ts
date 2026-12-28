import { Array, Option, pipe } from 'effect';
import type { ESTree, SourceCode, Variable } from 'vite-plus/lint/plugins';

import { stableConstInitializer } from './const-initializers.ts';
import { memberName } from './member-name.ts';
import { isNodeOfType } from './node-types.ts';
import { propertyValue } from './property-value.ts';
import { returnedExpressions } from './returned-expressions.ts';
import { resolveVariable } from './scope.ts';
import { unwrapSyntax } from './typed-wrappers.ts';
import { isReassigned } from './variable-bindings.ts';

/**
 * The function declaration a binding stands for.
 */
const declaredFunction = (variable: Variable): Option.Option<ESTree.Node> => {
  if (isReassigned(variable)) {
    return Option.none();
  }

  return pipe(
    Array.head(variable.defs),
    Option.map(({ node }) => {
      return node;
    }),
    Option.filter(isNodeOfType('FunctionDeclaration')),
  );
};

/**
 * What an expression that names a `const` or a function of the file stands for: the `const`'s initializer, without the
 * TypeScript wrappers around it, or the function declaration. None for a member, an import, a parameter and any other
 * expression, whose value the file does not show.
 */
export const namedDefinition = (sourceCode: SourceCode, expression: ESTree.Node): Option.Option<ESTree.Node> => {
  const binding = pipe(
    Option.liftPredicate(unwrapSyntax(expression), isNodeOfType('Identifier')),
    Option.flatMap((name) => {
      return resolveVariable(sourceCode, name);
    }),
  );

  const initializer = Option.map(Option.flatMap(binding, stableConstInitializer), unwrapSyntax<ESTree.Node>);

  return Option.orElse(initializer, () => {
    return Option.flatMap(binding, declaredFunction);
  });
};

/**
 * What an expression stands for in the file: the `const` or the function it names ({@link namedDefinition}), or itself,
 * without the TypeScript wrappers around it.
 */
export const writtenValue = (sourceCode: SourceCode, expression: ESTree.Node): ESTree.Node => {
  return Option.getOrElse(namedDefinition(sourceCode, expression), () => {
    return unwrapSyntax(expression);
  });
};

/**
 * What a member of an object of the file holds: the value of `refused` in `refusals.refused`, for a `const` of an
 * object literal.
 */
const memberDefinition = (sourceCode: SourceCode, member: ESTree.MemberExpression): Option.Option<ESTree.Node> => {
  return pipe(
    namedDefinition(sourceCode, member.object),
    Option.filter(isNodeOfType('ObjectExpression')),
    Option.flatMap((object) => {
      return Option.flatMap(memberName(member), (name) => {
        return propertyValue(object, name);
      });
    }),
    Option.map(unwrapSyntax<ESTree.Node>),
  );
};

/**
 * What a call calls, when its callee names a `const` or a function of the file ({@link namedDefinition}) or a function
 * of an object of the file: an arrow function, an `Effect.fn(…)(…)`.
 */
export const calledDefinition = (sourceCode: SourceCode, { callee }: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  return Option.orElse(namedDefinition(sourceCode, callee), () => {
    return pipe(
      Option.liftPredicate(unwrapSyntax<ESTree.Node>(callee), isNodeOfType('MemberExpression')),
      Option.flatMap((member) => {
        return memberDefinition(sourceCode, member);
      }),
    );
  });
};

/**
 * The values an expression may stand for: what the function of the file it calls returns, as the handlers of
 * `endedWith('reading')`, or else what it is or names ({@link writtenValue}). Only one call is followed, so what a
 * second function of the file returns stays the call it is.
 */
export const madeValues = (sourceCode: SourceCode, expression: ESTree.Node): readonly ESTree.Node[] => {
  const written = writtenValue(sourceCode, expression);

  return pipe(
    Option.liftPredicate(written, isNodeOfType('CallExpression')),
    Option.flatMap((call) => {
      return calledDefinition(sourceCode, call);
    }),
    Option.match({
      onNone: () => {
        return Array.of(written);
      },
      onSome: (maker) => {
        return Array.map(returnedExpressions(sourceCode, maker), unwrapSyntax<ESTree.Node>);
      },
    }),
  );
};
