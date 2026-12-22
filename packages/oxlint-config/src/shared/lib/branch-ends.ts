import { Array, Function, Match, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { constantValue } from './blind-functions.ts';
import { writtenValue } from './called-definition.ts';
import { isNodeOfType, isRuntimeFunction } from './node-types.ts';
import { referencePath, type References } from './references.ts';
import { returnedExpressions } from './result-functions.ts';

/**
 * The functions of `effect` that give what one of the functions they are given last returns: the cases of a `Match`,
 * and the `match` of a value with two forms.
 */
const BRANCHING = /^(?:Match\.(?:discriminator\w*|literals\w*|not|orElse|tag\w*|typeTags|valueTags|when\w*)|(?:Array|Boolean|Exit|Option|Result|UndefinedOr)\.match)$/u;

/**
 * What an effect ends with: an expression, or a function that is called with something the end does not say.
 */
export interface End {
  readonly isCalled: boolean;
  readonly node: ESTree.Node;
}

/**
 * An expression as an end.
 */
export const endWith = (node: ESTree.Node): End => {
  return {
    isCalled: false,
    node,
  };
};

/**
 * What a call of a function gives: what it returns where the file shows it, what a `Function.constant(…)` holds, or
 * the function itself, called.
 */
const functionEnds = (references: References, given: ESTree.Node): readonly End[] => {
  const written = writtenValue(references.sourceCode, given);

  if (isRuntimeFunction(written)) {
    return Array.map(returnedExpressions(references.sourceCode, written), endWith);
  }

  return Option.match(constantValue(references, written), {
    onNone: () => {
      return [
        {
          isCalled: true,
          node: written,
        },
      ];
    },
    onSome: (value) => {
      return [endWith(value)];
    },
  });
};

/**
 * The value of a property of an object literal; none for a spread.
 */
const valueOf = (property: ESTree.Node): Option.Option<ESTree.Node> => {
  return Option.map(Option.liftPredicate(property, isNodeOfType('Property')), ({ value }) => {
    return value;
  });
};

/**
 * The functions an argument gives: each value of a table of them (`{ onNone, onSome }`), or itself.
 */
const functionsIn = ({ sourceCode }: References, argument: ESTree.Node): readonly ESTree.Node[] => {
  return Match.value(writtenValue(sourceCode, argument)).pipe(
    Match.withReturnType<readonly ESTree.Node[]>(),
    Match.discriminator('type')('ObjectExpression', ({ properties }) => {
      return Array.flatMap(properties, (property) => {
        return Option.toArray(valueOf(property));
      });
    }),
    Match.orElse(Array.of<ESTree.Node>),
  );
};

/**
 * The function a call names, also where a call gives the one that is called (`Match.discriminator('kind')('a', f)`).
 */
const namedCallee = ({ callee }: ESTree.CallExpression): ESTree.Node => {
  return Option.match(Option.liftPredicate<ESTree.Node, ESTree.CallExpression>(callee, isNodeOfType('CallExpression')), {
    onNone: Function.constant(callee),
    onSome: (outer): ESTree.Node => {
      return outer.callee;
    },
  });
};

/**
 * What the branches of a call end with, where it is one of the {@link BRANCHING} functions; none for any other node.
 */
export const branchEnds = (references: References, node: ESTree.Node): Option.Option<readonly End[]> => {
  return pipe(
    Option.liftPredicate(node, isNodeOfType('CallExpression')),
    Option.filter((call) => {
      return Option.exists(referencePath(references, namedCallee(call)), (path) => {
        return BRANCHING.test(path);
      });
    }),
    Option.map((call) => {
      return pipe(
        Array.takeRight(call.arguments, 1),
        Array.flatMap((last) => {
          return functionsIn(references, last);
        }),
        Array.flatMap((given) => {
          return functionEnds(references, given);
        }),
      );
    }),
  );
};
