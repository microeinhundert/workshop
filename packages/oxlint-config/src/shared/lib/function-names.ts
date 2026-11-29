import { Function, Match, Option, Predicate } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import type { FunctionLike } from './local-definitions.ts';

/**
 * Name reported for a function that has no name of its own and is not bound to one.
 */
const ANONYMOUS_FUNCTION = 'anonymous function';

/**
 * Source text of a property key: its name, its literal value, or the computed expression.
 */
export const sourceKeyName = (sourceCode: SourceCode, key: ESTree.PropertyKey): string => {
  return Match.value(key).pipe(
    Match.discriminator('type')('Identifier', 'PrivateIdentifier', (named) => {
      return named.name;
    }),
    Match.discriminator('type')('Literal', (literal) => {
      return String(literal.value);
    }),
    Match.orElse((computed) => {
      return sourceCode.getText(computed);
    }),
  );
};

/**
 * Name of a function: its own, the binding it initializes, or the method it implements.
 */
export const functionName = (sourceCode: SourceCode, owner: FunctionLike): string => {
  if (Predicate.isNotNull(owner.id)) {
    return owner.id.name;
  }

  const { parent } = owner;

  if (parent.type === 'VariableDeclarator' && parent.id.type === 'Identifier') {
    return parent.id.name;
  }

  return Match.value(parent).pipe(
    Match.when(
      {
        type: 'MethodDefinition',
      },
      (method) => {
        return sourceKeyName(sourceCode, method.key);
      },
    ),
    Match.orElse(Function.constant(ANONYMOUS_FUNCTION)),
  );
};

/**
 * Name of the function enclosing a statement, or the anonymous name at module level.
 */
export const enclosingFunctionName = (sourceCode: SourceCode, owner: Option.Option<FunctionLike>): string => {
  return Option.match(owner, {
    onNone: Function.constant(ANONYMOUS_FUNCTION),
    onSome: (present) => {
      return functionName(sourceCode, present);
    },
  });
};
