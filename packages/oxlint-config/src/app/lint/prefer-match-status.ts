import { Array, Function, HashSet, Match, Option, pipe, Predicate, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { declarationPaths } from '../../shared/lib/module-imports.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The comparison operators that test a status code against a number.
 */
const COMPARISON_OPERATORS = HashSet.make('!==', '<', '<=', '===', '>', '>=');

/**
 * The `effect/http` exports whose import marks a module that handles client responses.
 */
const CLIENT_EXPORTS = ['HttpClient', 'HttpClientResponse'];

/**
 * Whether an import declaration brings `HttpClient` or `HttpClientResponse` from `effect/http`.
 */
const importsHttpClient = (declaration: ESTree.ImportDeclaration): boolean => {
  return Array.some(declarationPaths(declaration, 'effect/http'), ([, path]) => {
    return Array.some(CLIENT_EXPORTS, (name) => {
      return Array.contains(path, name);
    });
  });
};

/**
 * Whether a module imports `HttpClient` or `HttpClientResponse` from `effect/http`.
 */
const isClientModule = ({ body }: ESTree.Program): boolean => {
  return Array.some(body, (statement) => {
    return Option.exists(Option.liftPredicate(statement, isNodeOfType('ImportDeclaration')), importsHttpClient);
  });
};

/**
 * Whether a node is a read of a member named `status`, such as `response.status`.
 */
const isStatusRead = (node: ESTree.Node): boolean => {
  return Option.exists(Option.liftPredicate(unwrapSyntax(node), isNodeOfType('MemberExpression')), (member) => {
    return isMemberNamed(member, 'status');
  });
};

/**
 * Whether a node is a numeric literal.
 */
const isNumberLiteral = (node: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(node)).pipe(
    Match.discriminator('type')('Literal', ({ value }) => {
      return Predicate.isNumber(value);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a comparison sets a `status` read against a number, in the given order.
 */
const isStatusAgainstNumber = (status: ESTree.Node, number: ESTree.Node): boolean => {
  return isStatusRead(status) && isNumberLiteral(number);
};

/**
 * Whether a node is a comparison operator that tests a status code.
 */
const isComparison = ({ operator }: ESTree.BinaryExpression): boolean => {
  return HashSet.has(COMPARISON_OPERATORS, operator);
};

/**
 * Whether a comparison sets a `status` read against a number, on either side.
 */
const isStatusComparison: Predicate.Predicate<ESTree.BinaryExpression> = pipe(
  isComparison,
  Predicate.and(({ left, right }) => {
    return isStatusAgainstNumber(left, right) || isStatusAgainstNumber(right, left);
  }),
);

/**
 * Whether a node is the test of an `if` or of a conditional expression, directly or through `!`, `&&`, `||` and `??`.
 */
const isBranchTest = (node: ESTree.Node): boolean => {
  return Option.exists(Option.fromNullishOr(node.parent), (parent) => {
    return Match.value(parent).pipe(
      Match.discriminator('type')('IfStatement', 'ConditionalExpression', ({ test }) => {
        return test === node;
      }),
      Match.discriminator('type')('LogicalExpression', 'UnaryExpression', () => {
        return isBranchTest(parent);
      }),
      Match.orElse(Function.constFalse),
    );
  });
};

/**
 * Whether a node names a response, such as `response` or `redirectResponse`: the status of a job or a generation is no
 * HTTP status, so a predicate called on it stays.
 */
const namesResponse = (node: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(node)).pipe(
    Match.discriminator('type')('Identifier', ({ name }) => {
      return pipe(name, String.toLowerCase, String.includes('response'));
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a node reads the `status` of a response, such as `response.status`.
 */
const isResponseStatusRead = (node: ESTree.Node): boolean => {
  return Option.exists(Option.liftPredicate(unwrapSyntax(node), isNodeOfType('MemberExpression')), (member) => {
    return isMemberNamed(member, 'status') && namesResponse(member.object);
  });
};

/**
 * Whether a call passes a response's `status` as one of its arguments, such as `isKeyRefusal(response.status)`.
 */
const passesStatus = ({ arguments: callArguments }: ESTree.CallExpression): boolean => {
  return Array.some(callArguments, isResponseStatusRead);
};

/**
 * Rejects branching on a response's numeric `status` by hand: a `===`, `!==`, `<`, `<=`, `>` or `>=` comparison of a
 * `.status` read with a number literal, or a call given the `.status` of a value named as a response (a predicate such
 * as `isKeyRefusal(response.status)`), in the test of an `if` or a conditional expression.
 * `HttpClientResponse.matchStatus` names the cases (`'2xx'`, `404`, `orElse`) in one place. Only modules that import
 * `HttpClientResponse` or `HttpClient` from `effect/http` are checked: a server response (`HttpServerResponse`) has no
 * `matchStatus`.
 */
export const preferMatchStatus = defineRule({
  create: (context) => {
    const clientModule = isClientModule(context.sourceCode.ast);

    return {
      BinaryExpression: (node) => {
        if (clientModule && isStatusComparison(node) && isBranchTest(node)) {
          context.report({
            messageId: 'manualStatus',
            node,
          });
        }
      },
      CallExpression: (node) => {
        if (clientModule && passesStatus(node) && isBranchTest(node)) {
          context.report({
            messageId: 'manualStatus',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require HttpClientResponse.matchStatus instead of comparing a `.status` with a number, or passing it to a predicate, in an if or a conditional.',
    },
    messages: {
      manualStatus: "Branch on the status with `HttpClientResponse.matchStatus({ '2xx': …, 404: …, orElse: … })` instead of comparing `.status` with a number or passing it to a predicate.",
    },
    type: 'suggestion',
  },
});
