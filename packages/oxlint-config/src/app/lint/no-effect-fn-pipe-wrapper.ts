import { Array, Option, Predicate } from 'effect';
import { type Context, defineRule, type ESTree, type Variable } from 'vite-plus/lint/plugins';

import { pipeCall } from '../../shared/lib/pipe-calls.ts';
import { returnedExpression } from '../../shared/lib/predicate-lambdas.ts';
import { isReferenceStartingWith, isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';
import { constInitializer } from '../../shared/lib/variable-bindings.ts';

/**
 * The function constructors of `Effect`, by their qualified names.
 */
const FN_CONSTRUCTORS = ['Effect.fn', 'Effect.fnUntraced'];

/**
 * A function the rule inspects: a named arrow, function expression or function declaration.
 */
type InspectedFunction = ESTree.ArrowFunctionExpression | ESTree.Function;

/**
 * What a check reads besides the node: the lint context and the names that resolve to `effect`.
 */
interface Inspection {
  readonly context: Context;
  readonly references: References;
}

/**
 * Whether an expression is a function built by `Effect.fn`: `Effect.fnUntraced(function* …)`,
 * `Effect.fn(function* …)` or `Effect.fn('name')(function* …)`.
 */
const isEffectFn = (references: References, node: ESTree.Expression): boolean => {
  const built = unwrapSyntax(node);

  if (built.type !== 'CallExpression') {
    return false;
  }

  if (isReferenceTo(references, built.callee, FN_CONSTRUCTORS)) {
    return true;
  }

  return built.callee.type === 'CallExpression' && isReferenceTo(references, built.callee.callee, FN_CONSTRUCTORS);
};

/**
 * Whether a binding is read exactly once in its module: the wrapper is its only caller, so the combinator can move into
 * it. A function that other code calls too, without the combinator, is not folded.
 */
const isReadOnce = (variable: Variable): boolean => {
  return Predicate.isTupleOf(
    Array.filter(variable.references, (reference) => {
      return reference.isRead();
    }),
    1,
  );
};

/**
 * Whether a binding is declared under `export`, so other modules may call it.
 */
const isExported = (variable: Variable): boolean => {
  return Array.some(variable.defs, ({ node }) => {
    return node.parent?.parent?.type === 'ExportNamedDeclaration';
  });
};

/**
 * Whether a call passes on the parameters of a function as they are, in order and no others: the combinator can then
 * take them as the arguments `Effect.fn` hands it.
 */
const forwardsParameters = ({ params }: InspectedFunction, { arguments: passed }: ESTree.CallExpression): boolean => {
  if (params.length !== passed.length) {
    return false;
  }

  return Array.every(Array.zip(params, passed), ([parameter, argument]) => {
    if (parameter.type !== 'Identifier' || argument.type !== 'Identifier') {
      return false;
    }

    return parameter.name === argument.name;
  });
};

/**
 * Whether a call calls a `const` of this module that holds an `Effect.fn` function and that nothing else calls:
 * `chainConfig(file)`.
 */
const callsEffectFnBinding = ({ context, references }: Inspection, node: ESTree.Expression, wrapper: InspectedFunction): boolean => {
  const call = unwrapSyntax(node);

  if (call.type !== 'CallExpression' || !forwardsParameters(wrapper, call)) {
    return false;
  }

  if (call.callee.type !== 'Identifier') {
    return false;
  }

  return Option.exists(resolveVariable(context.sourceCode, call.callee), (variable) => {
    if (!isReadOnce(variable) || isExported(variable)) {
      return false;
    }

    return Option.exists(constInitializer(variable), (initializer) => {
      return isEffectFn(references, initializer);
    });
  });
};

/**
 * Whether a pipe ends in running the effect (`Effect.runPromise`), which makes the function a boundary that returns the
 * run's result, not an effect.
 */
const endsInRun = (references: References, steps: readonly ESTree.Node[]): boolean => {
  return Option.exists(Array.last(steps), (last) => {
    return isReferenceStartingWith(references, last, 'Effect.run');
  });
};

/**
 * Whether a function is a binding of its own, not a callback handed to a call: a declaration, or the initializer of a
 * variable (the callee of a test or an `Array.map` decides a callback's shape).
 */
const isNamedFunction = (node: InspectedFunction): boolean => {
  return node.type === 'FunctionDeclaration' || node.parent?.type === 'VariableDeclarator';
};

/**
 * Reports a named function that only returns `<Effect.fn constant>(…).pipe(…)`.
 */
const reportWrapper = (inspection: Inspection, node: InspectedFunction) => {
  const { context, references } = inspection;

  if (!isNamedFunction(node)) {
    return;
  }

  const wraps = Option.exists(returnedExpression(node), (returned) => {
    const call = unwrapSyntax(returned);

    if (call.type !== 'CallExpression') {
      return false;
    }

    return Option.exists(pipeCall(references, call), ({ steps, value }) => {
      return callsEffectFnBinding(inspection, value, node) && !endsInRun(references, steps);
    });
  });

  if (wraps) {
    context.report({
      messageId: 'pipedEffectFn',
      node,
    });
  }
};

/**
 * Rejects a function whose only statement returns `<constant>(…).pipe(…)` of a constant of its module that holds an
 * `Effect.fn` function that nothing else calls: the wrapper hides the operation's span under another name and puts the
 * piped combinator outside it. `Effect.fn` takes the combinator as an extra argument after its generator
 * (`Effect.fn('name')(function* …, Effect.timeout(limit))`), which receives the effect first and then the function's
 * arguments.
 */
export const noEffectFnPipeWrapper = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      ArrowFunctionExpression: (node) => {
        reportWrapper(
          {
            context,
            references,
          },
          node,
        );
      },
      FunctionDeclaration: (node) => {
        reportWrapper(
          {
            context,
            references,
          },
          node,
        );
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a function that only returns a call of an `Effect.fn` constant piped through combinators; pass the combinators to `Effect.fn` as transforms.',
    },
    messages: {
      pipedEffectFn:
        "This function only pipes a call of an `Effect.fn` function through combinators, which hides the operation under another name and, for a named `Effect.fn`, leaves them outside its span. Pass the combinators to `Effect.fn` after the generator: they receive the effect, then the function's arguments. In a named `Effect.fn` they then run inside the span: one span covers every retry or repetition, and a recovered failure no longer fails it.",
    },
    type: 'suggestion',
  },
});
