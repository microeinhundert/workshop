import { Array, Match, Option, pipe, Predicate } from 'effect';
import { type Context, defineRule, type ESTree, type Variable } from 'vite-plus/lint/plugins';

import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isQualifiedMember } from '../../shared/lib/qualified-member.ts';

/**
 * A function the rule inspects: an arrow, a function expression or a function declaration.
 */
type InspectedFunction = ESTree.ArrowFunctionExpression | ESTree.Function;

/**
 * Whether an expression is a call of `Effect.gen` itself, not of a method of its result such as `.pipe`.
 */
const isEffectGen = (node: ESTree.Node | null): boolean => {
  return node?.type === 'CallExpression' && isQualifiedMember(node.callee, ['Effect.gen']);
};

/**
 * Whether a function is handed straight to a call, as `it.effect('…', () => Effect.gen(…))` is: the callee decides
 * the callback's shape, so it is not a wrapper of its own.
 */
const isCallArgument = (node: InspectedFunction): boolean => {
  const { parent } = node;

  return (
    parent?.type === 'CallExpression' &&
    Array.some(parent.arguments, (argument) => {
      return argument === node;
    })
  );
};

/**
 * The argument of a block body's only statement, when that statement returns it.
 */
const onlyReturned = (block: ESTree.BlockStatement): Option.Option<ESTree.Node | null> => {
  return Option.flatMap(Array.get(block.body, 0), (statement) => {
    if (block.body.length !== 1 || statement.type !== 'ReturnStatement') {
      return Option.none();
    }

    return Option.some(statement.argument);
  });
};

/**
 * The expression a function body is alone: an arrow's expression body, or the argument of a block body's only
 * statement when that statement returns it.
 */
const soleResult = ({ body }: InspectedFunction): Option.Option<ESTree.Node | null> => {
  if (Predicate.isNullish(body)) {
    return Option.none();
  }

  return Match.value(body).pipe(
    Match.when(
      {
        type: 'BlockStatement',
      },
      onlyReturned,
    ),
    Match.orElse((expression) => {
      return Option.some<ESTree.Node | null>(expression);
    }),
  );
};

/**
 * Reports a function whose body is nothing but `Effect.gen(…)`, which `Effect.fnUntraced` writes directly.
 */
const reportWrapper = (context: Context, node: InspectedFunction) => {
  if (isCallArgument(node) || !Option.exists(soleResult(node), isEffectGen)) {
    return;
  }

  context.report({
    messageId: 'effectGenWrapper',
    node,
  });
};

/**
 * Whether a call is `Effect.fnUntraced(…)`, which opens no span: `Effect.gen` is the same effect. A named
 * `Effect.fn('name')(…)` opens a span that `Effect.gen` would drop.
 */
const isFunctionBuilder = (call: ESTree.CallExpression): boolean => {
  return isQualifiedMember(call.callee, ['Effect.fnUntraced']);
};

/**
 * The generator a declarator hands to `Effect.fnUntraced(…)`, none for any other initializer.
 */
const generatorOfFunctionBuilder = (declarator: ESTree.VariableDeclarator): Option.Option<ESTree.Node> => {
  return Option.fromNullishOr(declarator.init).pipe(
    Option.filter((init): init is ESTree.CallExpression => {
      return init.type === 'CallExpression';
    }),
    Option.filter(isFunctionBuilder),
    Option.flatMap((call) => {
      return Array.get(call.arguments, 0);
    }),
  );
};

/**
 * Whether a function is a generator.
 */
const isGeneratorFunction: Predicate.Predicate<ESTree.Function> = ({ generator }) => {
  return generator;
};

/**
 * Whether a function takes no parameters.
 */
const takesNoParameters: Predicate.Predicate<ESTree.Function> = ({ params }) => {
  return params.length === 0;
};

/**
 * Whether a node is a generator function without parameters.
 */
const isParameterlessGenerator: Predicate.Predicate<ESTree.Node> = pipe(isNodeOfType('FunctionExpression'), Predicate.compose(isGeneratorFunction), Predicate.compose(takesNoParameters));

/**
 * Whether a reference is a read that calls the binding, as `name()` does.
 */
const isCall = (reference: Variable['references'][number]): boolean => {
  const { parent } = reference.identifier;

  return parent?.type === 'CallExpression' && parent.callee === reference.identifier;
};

/**
 * Whether a binding is read exactly once in its module, and that read calls it.
 */
const isCalledOnce = (variable: Variable): boolean => {
  const reads = Array.filter(variable.references, (reference) => {
    return reference.isRead();
  });

  return reads.length === 1 && Array.every(reads, isCall);
};

/**
 * Reports a parameterless `Effect.fnUntraced` function that its module calls exactly once: it is a one-shot
 * effect, which `Effect.gen` writes as a constant.
 */
const reportOneShot = (context: Context, declarator: ESTree.VariableDeclarator) => {
  const isOneShot = Option.exists(generatorOfFunctionBuilder(declarator), isParameterlessGenerator) && Array.some(context.sourceCode.getDeclaredVariables(declarator), isCalledOnce);

  if (isOneShot) {
    context.report({
      messageId: 'oneShotFunction',
      node: declarator,
    });
  }
};

/**
 * Rejects a function that only wraps and returns `Effect.gen(…)`; Effect's guidance writes it with
 * `Effect.fnUntraced(function* (…) { … })` (or `Effect.fn` with a span name), which also takes its parameters. A
 * function that adds to the effect, such as `.pipe(…)`, or does anything before returning it, is not a wrapper, and
 * neither is a callback handed straight to a call, such as a test's `() => Effect.gen(…)`. It also rejects a
 * parameterless `Effect.fnUntraced` function that its module calls exactly once, which is an `Effect.gen` constant;
 * a function that takes parameters or is reused stays, and so does a named `Effect.fn('name')`, whose span
 * `Effect.gen` would drop.
 */
export const noEffectGenWrapper = defineRule({
  create: (context) => {
    return {
      ArrowFunctionExpression: (node) => {
        reportWrapper(context, node);
      },
      FunctionDeclaration: (node) => {
        reportWrapper(context, node);
      },
      FunctionExpression: (node) => {
        reportWrapper(context, node);
      },
      VariableDeclarator: (node) => {
        reportOneShot(context, node);
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a function that only wraps and returns Effect.gen, and a one-shot parameterless Effect.fnUntraced; write them with Effect.fnUntraced or Effect.fn, or as an Effect.gen constant.',
    },
    messages: {
      effectGenWrapper: 'This function only wraps `Effect.gen`. Write it as `Effect.fnUntraced(function* (…) { … })`, or `Effect.fn` with a span name.',
      oneShotFunction: 'This parameterless `Effect.fnUntraced` function is called once. Write it as an `Effect.gen` constant.',
    },
    type: 'suggestion',
  },
});
