import { Array, Function, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { pipeCall } from '../../shared/lib/effect/pipe-calls.ts';
import { listContainsNode } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The searches over a list of effects' results.
 */
const FIND_FIRST = ['Array.findFirst'];

/**
 * The predicates that pick the first present value of a list of `Option`s, or the first truthy one.
 */
const PRESENCE_TESTS = ['Function.identity', 'identity', 'Option.isSome'];

/**
 * The functions that run an effect for every element of a list.
 */
const RUN_ALL = ['Effect.all', 'Effect.forEach'];

/**
 * The function that maps the success of an effect.
 */
const EFFECT_MAP = ['Effect.map'];

/**
 * Whether a node is `Array.findFirst` with the given number of arguments, the last of them a presence test.
 */
const isPresenceSearch = (references: References, node: ESTree.Node, arity: number): node is ESTree.CallExpression => {
  if (node.type !== 'CallExpression' || !isReferenceTo(references, node.callee, FIND_FIRST) || node.arguments.length !== arity) {
    return false;
  }

  return Option.exists(Array.last(node.arguments), (test) => {
    return isReferenceTo(references, unwrapSyntax(test), PRESENCE_TESTS);
  });
};

/**
 * Whether a binding's initializer is `yield* Effect.forEach(…)` (or `Effect.all`).
 */
const yieldsRunAll = (references: References, init: ESTree.Expression | null): boolean => {
  if (init?.type !== 'YieldExpression' || !init.delegate) {
    return false;
  }

  return init.argument?.type === 'CallExpression' && isReferenceTo(references, init.argument.callee, RUN_ALL);
};

/**
 * The call a node is the callee object or first argument of, with the node as the value that call reads: `pipe(x, …)`,
 * `x.pipe(…)` and `Array.findFirst(x, …)` alike.
 */
const callReading = (identifier: ESTree.Node): Option.Option<ESTree.CallExpression> => {
  const { parent } = identifier;

  if (parent?.type === 'MemberExpression' && parent.object === identifier && parent.parent?.type === 'CallExpression') {
    return Option.some(parent.parent);
  }

  if (parent?.type !== 'CallExpression') {
    return Option.none();
  }

  return Option.some(parent);
};

/**
 * The presence searches that read a value held in a binding: `Array.findFirst(x, test)` and a `findFirst(test)` step of
 * a pipe that starts from `x`.
 */
const searchesOf = (references: References, identifier: ESTree.Node): readonly ESTree.Node[] => {
  return Option.match(callReading(identifier), {
    onNone: Function.constant([]),
    onSome: (call) => {
      if (isPresenceSearch(references, call, 2) && call.arguments[0] === identifier) {
        return [call];
      }

      return Option.match(pipeCall(references, call), {
        onNone: Function.constant([]),
        onSome: ({ steps }) => {
          return Array.filter(steps, (step) => {
            return isPresenceSearch(references, step, 1);
          });
        },
      });
    },
  });
};

/**
 * Whether a presence search is the mapper of `Effect.map`, which reads the results of an effect.
 */
const mapsEffect = (references: References, search: ESTree.CallExpression): boolean => {
  const { parent } = search;

  if (parent?.type !== 'CallExpression' || !isReferenceTo(references, parent.callee, EFFECT_MAP)) {
    return false;
  }

  return listContainsNode(parent.arguments, search);
};

/**
 * Requires `Effect.findFirstFilter` to find the first success of a list of effects, instead of running every effect
 * with `yield* Effect.forEach(…)` (or `Effect.all`) and searching the results for the first present one with
 * `Array.findFirst(results, Function.identity)` or `Option.isSome`, which runs the effects after the first match too
 * and fails when one of them fails.
 */
export const preferEffectFindFirstFilter = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    /**
     * Reports a search.
     */
    const report = (node: ESTree.Node) => {
      context.report({
        messageId: 'findFirstFilter',
        node,
      });
    };

    return {
      CallExpression: (node) => {
        if (isPresenceSearch(references, node, 1) && mapsEffect(references, node)) {
          report(node);
        }
      },
      VariableDeclarator: (node) => {
        if (node.id.type !== 'Identifier' || !yieldsRunAll(references, node.init)) {
          return;
        }

        Array.forEach(context.sourceCode.getDeclaredVariables(node), (variable) => {
          Array.forEach(variable.references, (reference) => {
            if (reference.from.variableScope !== variable.scope.variableScope) {
              return;
            }

            Array.forEach(searchesOf(references, reference.identifier), report);
          });
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `Effect.findFirstFilter` to find the first success of a list of effects, not a search of the results of `Effect.forEach`.',
    },
    messages: {
      findFirstFilter:
        'Searching the results of every effect for the first present one runs the effects after the first match too, and a failure there fails the whole search. Find the first match with `Effect.findFirstFilter(items, (item) => Effect.map(run(item), Result.fromOption(Function.constVoid)))`, which runs the effects only up to the first match and returns an `Option`; for an effect that answers a `boolean`, `Effect.findFirst(items, (item) => run(item))`. Both run one element at a time, so a search that relied on the concurrency of its `Effect.forEach` becomes sequential.',
    },
    type: 'suggestion',
  },
});
