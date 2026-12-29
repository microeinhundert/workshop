import { Array, Boolean, Function, Option } from 'effect';
import { defineRule, type ESTree, type SourceCode, type Variable } from 'vite-plus/lint/plugins';

import { constInitializer } from '../../shared/lib/const-initializers.ts';
import { enclosingBoundary } from '../../shared/lib/function-boundary.ts';
import { memberName } from '../../shared/lib/member-name.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { packageReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The methods a promise chain is built with.
 */
const PROMISE_METHODS = ['catch', 'finally', 'then'];

/**
 * The callee of a promise method's call (`receiver.then(…)`, `.catch(…)` or `.finally(…)`), or none for any other call.
 */
const promiseMethodCallee = (call: ESTree.CallExpression): Option.Option<ESTree.MemberExpression> => {
  return Option.filter(Option.liftPredicate(call.callee, isNodeOfType('MemberExpression')), (member) => {
    return Option.exists(memberName(member), (name) => {
      return Array.contains(PROMISE_METHODS, name);
    });
  });
};

/**
 * Whether a call is the receiver of a further promise method, so that a chain is reported once, at its last call.
 */
const continuesChain = (call: ESTree.CallExpression): boolean => {
  const { parent } = call;

  if (parent.type !== 'MemberExpression' || parent.object !== call) {
    return false;
  }

  return parent.parent.type === 'CallExpression' && Option.isSome(promiseMethodCallee(parent.parent));
};

/**
 * The receiver a promise chain starts from: the receiver of its first promise
 * method, below every `.then`, `.catch` and `.finally` call of the chain.
 */
const chainRoot = (receiver: ESTree.Node): ESTree.Node => {
  const inner = unwrapSyntax(receiver);

  if (inner.type !== 'CallExpression') {
    return inner;
  }

  return Option.match(promiseMethodCallee(inner), {
    onNone: Function.constant(inner),
    onSome: (member) => {
      return chainRoot(member.object);
    },
  });
};

/**
 * Whether a call is a promise chain's last call: a promise method whose receiver is no module of Effect, since
 * `Effect.catch(…)` and `Stream.catch(…)` are Effect's own functions, not a promise's `.catch`, and whose chain does
 * not start at a dynamic `import(…)`. A bin loads its entry with `import('./cli.ts').catch(…)` on purpose: a top-level
 * `await` turns off the build's chunk optimizations for the module, so the chain is the form to keep there.
 */
const isPromiseChain = (references: References, call: ESTree.CallExpression): boolean => {
  return Option.exists(promiseMethodCallee(call), (member) => {
    return Boolean.every([!continuesChain(call), Option.isNone(referencePath(references, member.object)), chainRoot(member.object).type !== 'ImportExpression']);
  });
};

/**
 * Whether a node is an async function: a declaration, an expression or an arrow function.
 */
const isAsyncFunction = (node: ESTree.Node): boolean => {
  if (node.type !== 'ArrowFunctionExpression' && node.type !== 'FunctionExpression' && node.type !== 'FunctionDeclaration') {
    return false;
  }

  return node.async;
};

/**
 * Whether a binding is an async function: declared as one (`async function main`)
 * or a `const` initialized with one (`const main = async () => …`).
 */
const isAsyncBinding = (variable: Variable): boolean => {
  return (
    Option.exists(Array.head(variable.defs), (definition) => {
      return isAsyncFunction(definition.node);
    }) || Option.exists(constInitializer(variable), isAsyncFunction)
  );
};

/**
 * Whether a call is a statement calling an async function by name.
 */
const callsAsyncFunction = (sourceCode: SourceCode, call: ESTree.CallExpression): boolean => {
  if (call.parent.type !== 'ExpressionStatement' || call.callee.type !== 'Identifier') {
    return false;
  }

  return Option.exists(resolveVariable(sourceCode, call.callee), isAsyncBinding);
};

/**
 * The message a top-level call reports, or none when it leaves no promise unawaited.
 */
const messageOf = (references: References, call: ESTree.CallExpression): Option.Option<'asyncCall' | 'asyncIife' | 'promiseChain'> => {
  if (isPromiseChain(references, call)) {
    return Option.some('promiseChain');
  }

  if (isAsyncFunction(unwrapSyntax(call.callee))) {
    return Option.some('asyncIife');
  }

  if (callsAsyncFunction(references.sourceCode, call)) {
    return Option.some('asyncCall');
  }

  return Option.none();
};

/**
 * Requires a top-level `await` at module top level over a promise chain (`.then`, `.catch`, `.finally`),
 * an async IIFE or a statement calling an async function. It replaces `unicorn/prefer-top-level-await`,
 * which reads every member named `catch` as a promise's, `Effect.catch(…)` in a top-level pipe included;
 * here a call on a module of Effect is none. A chain that starts at a dynamic `import(…)` is left alone,
 * since a top-level `await` would turn off the build's chunk optimizations for the module.
 */
export const preferTopLevelAwait = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (enclosingBoundary(node).type !== 'Program') {
          return;
        }

        Option.match(messageOf(references, node), {
          onNone: Function.constVoid,
          onSome: (messageId) => {
            context.report({
              messageId,
              node,
            });
          },
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require a top-level `await` over a promise chain, an async IIFE or an async function call at module top level.',
    },
    messages: {
      asyncCall: 'Await the async function at module top level (`await main();`) rather than calling it without `await`.',
      asyncIife: 'Await at module top level rather than wrapping the code in an async IIFE.',
      promiseChain: 'Await the promise at module top level rather than chaining `.then`, `.catch` or `.finally` on it.',
    },
    type: 'suggestion',
  },
});
